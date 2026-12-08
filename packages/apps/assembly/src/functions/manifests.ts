import {
  type EntityData,
  executeGraphQLQuery,
  type SendSponsoredTransactionFn,
  SponsoredTransactionActions,
  type SponsoredTransactionOutput,
} from '@evefrontier/dapp-kit'

import { sendEntityAction } from './sponsoredAssembly'

/**
 * Create, attach and detach an Assembly's main manifest, as sponsored
 * transactions through wallet-core's `MANIFEST_*` actions (the creation
 * service's `manifests/create|attach|detach` routes,
 * eve-frontier-go-services#1691). The gateway answers 403 when the signer
 * doesn't own the Assembly, or is neither the manifest's author nor on it,
 * and 409 when the manifest is already attached.
 *
 * What the console knows about manifests is kept here, in this session only:
 * there is no read route yet for a wallet's manifests or for the one attached
 * to an Assembly. So after a reload an attached Assembly shows as having
 * none, and only manifests created since then can be attached. Swap
 * {@link getManifestSnapshot} for the reads when they exist.
 */

/** A manifest the console knows of. */
export interface Manifest {
  /** Object id */
  id: string
  name: string
  /** Characters on it; unknown (null) for one not created in this session */
  controllers: number | null
}

/** Manifest names are capped because the sponsor pays to store them. */
export const MAX_MANIFEST_NAME_BYTES = 64

/**
 * @returns Why the name can't be used, or null when it can
 */
export function validateManifestName(name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed) return 'Enter a name.'
  if (new TextEncoder().encode(trimmed).length > MAX_MANIFEST_NAME_BYTES) {
    return `Use ${MAX_MANIFEST_NAME_BYTES} bytes or fewer.`
  }
  return null
}

// ---------------------------------------------------------------------------
// Session store
// ---------------------------------------------------------------------------

let manifests: Manifest[] = []
/** Assembly id → id of its main manifest */
let attached: Record<string, string> = {}
const listeners = new Set<() => void>()

/** For `useSyncExternalStore`. */
export function subscribeManifests(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export interface ManifestSnapshot {
  manifests: Manifest[]
  attached: Record<string, string>
}

let snapshot: ManifestSnapshot = { manifests, attached }
const publish = () => {
  snapshot = { manifests, attached }
  for (const listener of listeners) listener()
}

/** The current store; a new object whenever anything changes. */
export const getManifestSnapshot = (): ManifestSnapshot => snapshot

/** Test hook: empties the store. */
export function resetManifests(): void {
  manifests = []
  attached = {}
  publish()
}

// ---------------------------------------------------------------------------
// Reading the new manifest's id
// ---------------------------------------------------------------------------

const MANIFEST_CREATED = '::manifest::ManifestCreated'
const EVENTS_BY_DIGEST = `
  query GetTransactionEvents($digest: String!) {
    transaction(digest: $digest) {
      effects {
        events {
          nodes {
            contents { type { repr } json }
          }
        }
      }
    }
  }
`
const OBJECT_ID = /^0x[0-9a-fA-F]{1,64}$/
/** The indexer can lag the execution that just returned its digest. */
const READ_ATTEMPTS = 6
const READ_DELAY_MS = 1000

interface EventsResponse {
  data?: {
    transaction?: {
      effects?: {
        events?: {
          nodes?: {
            contents?: { type?: { repr?: string }; json?: unknown }
          }[]
        }
      }
    } | null
  }
}

/** The manifest id in a `ManifestCreated` event's JSON. */
export function manifestIdFromEvent(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null
  const fields = Object.entries(json as Record<string, unknown>)
  const named = fields.find(
    ([key, value]) =>
      /manifest/i.test(key) &&
      typeof value === 'string' &&
      OBJECT_ID.test(value),
  )
  return (named?.[1] as string | undefined) ?? null
}

/**
 * Reads the new manifest's id from the `ManifestCreated` event of the create
 * transaction, which the gateway only returns by digest.
 *
 * @throws When the event isn't found, after a few tries
 */
export async function readCreatedManifestId(digest: string): Promise<string> {
  for (let attempt = 0; attempt < READ_ATTEMPTS; attempt++) {
    if (attempt) {
      await new Promise((resolve) => setTimeout(resolve, READ_DELAY_MS))
    }
    const response = await executeGraphQLQuery<EventsResponse['data']>(
      EVENTS_BY_DIGEST,
      { digest },
    )
    const nodes = response.data?.transaction?.effects?.events?.nodes ?? []
    for (const node of nodes) {
      if (node.contents?.type?.repr?.endsWith(MANIFEST_CREATED)) {
        const id = manifestIdFromEvent(node.contents.json)
        if (id) return id
      }
    }
  }
  throw new Error("Couldn't read the new manifest's id from its transaction.")
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** What an Assembly manifest action needs. */
interface ManifestTransaction {
  entity: EntityData
  sendSponsoredTransaction: SendSponsoredTransactionFn
}

/**
 * CREATE MANIFEST: an empty manifest whose cap goes to the signer, who
 * becomes its author. Not attached to anything.
 *
 * @returns The create transaction's output and the new manifest's id
 */
export async function createManifest({
  name,
  sendSponsoredTransaction,
}: {
  name: string
  sendSponsoredTransaction: SendSponsoredTransactionFn
}): Promise<SponsoredTransactionOutput & { manifestId: string }> {
  const trimmed = name.trim()
  const problem = validateManifestName(trimmed)
  if (problem) throw new Error(problem)
  const output = await sendSponsoredTransaction({
    txAction: SponsoredTransactionActions.MANIFEST_CREATE,
    name: trimmed,
  })
  const manifestId = await readCreatedManifestId(output.digest)
  manifests = [...manifests, { id: manifestId, name: trimmed, controllers: 0 }]
  publish()
  return { ...output, manifestId }
}

/** ATTACH MANIFEST: makes it the Assembly's main manifest, replacing any. */
export async function attachManifest({
  entity,
  manifestId,
  sendSponsoredTransaction,
}: ManifestTransaction & {
  manifestId: string
}): Promise<SponsoredTransactionOutput> {
  const output = await sendEntityAction({
    txAction: SponsoredTransactionActions.MANIFEST_ATTACH,
    manifestId,
    entity,
    sendSponsoredTransaction,
  })
  attached = { ...attached, [entity.key.id]: manifestId }
  publish()
  return output
}

/** DETACH MANIFEST: the manifest and its policy are kept. */
export async function detachManifest({
  entity,
  sendSponsoredTransaction,
}: ManifestTransaction): Promise<SponsoredTransactionOutput> {
  const output = await sendEntityAction({
    txAction: SponsoredTransactionActions.MANIFEST_DETACH,
    entity,
    sendSponsoredTransaction,
  })
  const { [entity.key.id]: _detached, ...rest } = attached
  attached = rest
  publish()
  return output
}

/**
 * CREATE AND ATTACH: two transactions, since the new manifest's id is only
 * known from the create transaction's event. Resolves with the attach. If the
 * attach fails, the manifest still exists and shows in the Attach list.
 */
export async function createAndAttachManifest({
  entity,
  name,
  sendSponsoredTransaction,
}: ManifestTransaction & {
  name: string
}): Promise<SponsoredTransactionOutput> {
  const { manifestId } = await createManifest({
    name,
    sendSponsoredTransaction,
  })
  return attachManifest({ entity, manifestId, sendSponsoredTransaction })
}
