import type { Manifest } from './manifestsState'

/**
 * Which manifest is attached is read from the Assembly's Policy on-chain
 * (`EntityData.manifestId`). What the console knows about the rest is kept
 * here, in this session only: there is no read route yet for a wallet's
 * manifests, so after a reload only manifests created since then can be
 * attached. Swap {@link getManifestSnapshot} for that read when it exists.
 */

let manifests: Manifest[] = []
const listeners = new Set<() => void>()

/** For `useSyncExternalStore`. */
export function subscribeManifests(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export interface ManifestSnapshot {
  /** The wallet and tenant the manifests belong to (see {@link scopeManifests}) */
  scope: string | null
  manifests: Manifest[]
}

let scope: string | null = null
let snapshot: ManifestSnapshot = { scope, manifests }
const publish = () => {
  snapshot = { scope, manifests }
  for (const listener of listeners) listener()
}

/** The current store; a new object whenever anything changes. */
export const getManifestSnapshot = (): ManifestSnapshot => snapshot

/** The store key for a wallet on a tenant; null without a wallet. */
export const manifestScope = (
  address: string | null,
  tenant: string | null | undefined,
): string | null => (address ? `${address}:${tenant ?? ''}` : null)

/**
 * The session's manifests for `key`. Readers use this rather than
 * `snapshot.manifests`: the store is rescoped in an effect, after the render
 * that first sees a new wallet or tenant, and that render must not show the
 * previous one's manifests.
 */
export const manifestsFor = (
  current: ManifestSnapshot,
  key: string | null,
): Manifest[] => (current.scope === key ? current.manifests : [])

/**
 * Keys the store to the connected wallet and tenant: the manifests of one
 * are not the other's, so a change of either empties the store.
 */
export function scopeManifests(key: string | null): void {
  if (key === scope) return
  scope = key
  manifests = []
  publish()
}

/**
 * Drops session manifests the chain now shows the wallet's cap for. A session
 * entry only stands in until the indexer catches up: once the chain confirms
 * it, later reads decide, so a cap transferred away stops counting as held.
 */
export function confirmManifests(ids: ReadonlySet<string>): void {
  if (!manifests.some((m) => ids.has(m.id))) return
  manifests = manifests.filter((m) => !ids.has(m.id))
  publish()
}

/**
 * Adds a manifest created while the store was keyed to `startedIn`; nothing
 * if it has since been rescoped to another wallet or tenant.
 */
export function addSessionManifest(
  startedIn: string | null,
  manifest: Manifest,
): void {
  if (scope !== startedIn) return
  manifests = [...manifests, manifest]
  publish()
}

/** Test hook: empties the store. */
export function resetManifests(): void {
  manifests = []
  publish()
}
