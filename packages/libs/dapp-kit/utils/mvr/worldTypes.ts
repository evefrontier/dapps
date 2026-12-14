import { type ApiTier, VALID_TIERS } from '@evefrontier/wallet-core/jwt'
import {
  getMvrCache,
  TENANT_CONFIG,
  type TenantId,
  type WorldPackage,
  type WorldPackageVersionsClient,
  type WorldTypeKey,
  getWorldPackageId as walletCoreGetWorldPackageId,
  getWorldType as walletCoreGetWorldType,
  worldMvrName,
} from '@evefrontier/wallet-core/tenant'

/**
 * World types and package ids are resolved by @evefrontier/wallet-core from its
 * embedded MVR snapshot, per world tier (`@evefrontier/world-<package>-<tier>`).
 * Each type is pinned to the package version in which it was first defined (its
 * type-origin), which is what on-chain type tags carry.
 */

const isApiTier = (value: string): value is ApiTier =>
  (VALID_TIERS as readonly string[]).includes(value)

/**
 * The world tier to resolve against: VITE_EVE_WORLD_TIER when set, otherwise the
 * tenant's tier from TENANT_CONFIG.
 *
 * @param tenant - Tenant id (e.g. from `?tenant=`); used when no env tier is set
 * @returns The world tier
 * @throws If VITE_EVE_WORLD_TIER is not a valid tier, or there is no env tier
 *   and the tenant is unknown
 * @category Utilities - Config
 */
export function getWorldTier(tenant?: string): ApiTier {
  const envTier = import.meta.env.VITE_EVE_WORLD_TIER
  if (envTier) {
    if (!isApiTier(envTier)) {
      throw new Error(
        `Invalid VITE_EVE_WORLD_TIER "${envTier}". Expected one of: ${VALID_TIERS.join(', ')}.`,
      )
    }
    return envTier
  }

  const config = tenant ? TENANT_CONFIG[tenant as TenantId] : undefined
  if (!config) {
    throw new Error(
      `No world tier for tenant "${tenant ?? ''}". Set VITE_EVE_WORLD_TIER or use a known tenant.`,
    )
  }
  return config.worldTier
}

/**
 * Resolve a world Move type to its fully-qualified, type-origin tag.
 *
 * @param key - Package-qualified key, e.g. `core::entity_key::EntityKey`
 * @param tenant - Tenant whose tier to use when VITE_EVE_WORLD_TIER is unset
 * @returns The type tag, e.g. `0x…::entity_key::EntityKey`
 * @throws If the tier cannot be determined or has no MVR resolution
 * @category Utilities - Config
 */
export const getWorldType = (key: WorldTypeKey, tenant?: string): string =>
  walletCoreGetWorldType(getWorldTier(tenant), key)

/**
 * A world package's id (type-origin) for the resolved tier.
 *
 * @param pkg - World package, e.g. `core` or `inventory`
 * @param tenant - Tenant whose tier to use when VITE_EVE_WORLD_TIER is unset
 * @throws If the tier cannot be determined or has no MVR resolution
 * @category Utilities - Config
 */
export const getWorldPackageId = (pkg: WorldPackage, tenant?: string): string =>
  walletCoreGetWorldPackageId(getWorldTier(tenant), pkg)

/**
 * The id of a world package's latest version for the resolved tier, as the
 * MVR snapshot recorded it. Read from the same snapshot as the types, so a
 * call stays on the world the types belong to even after the live MVR name
 * moves to a new deployment. A world upgrade after the snapshot is not seen
 * here; {@link resolveWorldCallPackageId} asks the chain for it.
 *
 * @param pkg - World package, e.g. `power`
 * @param tenant - Tenant whose tier to use when VITE_EVE_WORLD_TIER is unset
 * @throws If the tier cannot be determined or the snapshot has no such package
 * @category Utilities - Config
 */
export function getWorldCallPackageId(
  pkg: WorldPackage,
  tenant?: string,
): string {
  const tier = getWorldTier(tenant)
  const name = worldMvrName(pkg, tier)
  const id = mvrPackageId(name)
  if (!id) throw new Error(`No MVR resolution for "${name}".`)
  return id
}

/**
 * {@link getWorldCallPackageId}, or null when the tier cannot be determined
 * or the MVR snapshot has no such package, for callers that fall back.
 *
 * @param pkg - World package, e.g. `power`
 * @param tenant - Tenant whose tier to use when VITE_EVE_WORLD_TIER is unset
 * @category Utilities - Config
 */
export function tryGetWorldCallPackageId(
  pkg: WorldPackage,
  tenant?: string,
): string | null {
  let tier: ApiTier
  try {
    tier = getWorldTier(tenant)
  } catch {
    return null
  }
  return mvrPackageId(worldMvrName(pkg, tier)) ?? null
}

/** How long a looked-up latest version is reused before asking again. */
const LATEST_VERSION_CACHE_MS = 5 * 60_000
/** How long a fallback is reused after a failed or empty lookup. */
const RETRY_AFTER_FAILURE_MS = 30_000
const LATEST_VERSION_TIMEOUT_MS = 5_000

/** Id to call per snapshot package id, and until when to reuse it. */
const latestVersions = new Map<string, { id: string; until: number }>()
/** The lookup in progress per snapshot package id, shared by its callers. */
const inFlight = new Map<string, Promise<string>>()

/** Empties the latest-version cache. For tests. @internal */
export function clearWorldCallPackageCache(): void {
  latestVersions.clear()
  inFlight.clear()
}

/**
 * The id of a world package's latest on-chain version for the resolved tier:
 * what a Move call targets. Starts from the MVR snapshot's id
 * ({@link getWorldCallPackageId}) and reads that package's version history
 * from the fullnode, so a world upgrade is called without a new dapp-kit
 * release, while a call never leaves the snapshot's deployment (only the
 * holder of a package's UpgradeCap can add a version to it). Found versions
 * are reused for five minutes. When the lookup fails or finds nothing, the
 * last version found is used, or the snapshot's id, and the lookup is retried
 * after 30 seconds. Concurrent callers share one lookup.
 *
 * The fullnode is trusted: the returned id is not checked against the
 * snapshot package, so a dishonest fullnode could name another package. Use
 * a fullnode you trust when the id is the target of a call users sign.
 *
 * @param client - Sui gRPC client for the world's network (testnet)
 * @param pkg - World package, e.g. `power`
 * @param tenant - Tenant whose tier to use when VITE_EVE_WORLD_TIER is unset
 * @throws If the tier cannot be determined or the snapshot has no such package
 * @category Utilities - Config
 */
export async function resolveWorldCallPackageId(
  client: WorldPackageVersionsClient,
  pkg: WorldPackage,
  tenant?: string,
): Promise<string> {
  const snapshotId = getWorldCallPackageId(pkg, tenant)
  const known = latestVersions.get(snapshotId)
  if (known && Date.now() < known.until) return known.id
  const pending = inFlight.get(snapshotId)
  if (pending) return pending
  const remember = (id: string, forMs: number) => {
    latestVersions.set(snapshotId, { id, until: Date.now() + forMs })
    return id
  }
  const fallBack = () =>
    remember(known?.id ?? snapshotId, RETRY_AFTER_FAILURE_MS)
  const lookup = lookUpLatestVersion(client, snapshotId)
    .then((latest) =>
      latest ? remember(latest, LATEST_VERSION_CACHE_MS) : fallBack(),
    )
    .catch(fallBack)
    .finally(() => inFlight.delete(snapshotId))
  inFlight.set(snapshotId, lookup)
  return lookup
}

/** The highest version's id in a package's version history, if it has any. */
async function lookUpLatestVersion(
  client: WorldPackageVersionsClient,
  packageId: string,
): Promise<string | undefined> {
  let latest: { id: string; version: bigint } | undefined
  let pageToken: Uint8Array | undefined
  do {
    const { response } = await client.movePackageService.listPackageVersions(
      { packageId, ...(pageToken && { pageToken }) },
      { timeout: LATEST_VERSION_TIMEOUT_MS },
    )
    for (const { packageId: id, version } of response.versions) {
      if (id && version !== undefined && version > (latest?.version ?? -1n)) {
        latest = { id, version }
      }
    }
    pageToken = response.nextPageToken?.length
      ? response.nextPageToken
      : undefined
  } while (pageToken)
  return latest?.id
}

// Every tier's world, live included, is registered on testnet MVR.
const mvrPackageId = (name: string): string | undefined => {
  const packages: Record<string, string | undefined> =
    getMvrCache('testnet').packages
  return packages[name]
}

/** Type string for the core ObjectRegistry. @category Utilities - Config */
export const getObjectRegistryType = (tenant?: string): string =>
  getWorldType('core::object_registry::ObjectRegistry', tenant)
