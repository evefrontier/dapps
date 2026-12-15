import {
  type EntityData,
  executeGraphQLQuery,
  type SendSponsoredTransactionFn,
  SponsoredTransactionActions,
  type SponsoredTransactionOutput,
} from '@evefrontier/dapp-kit'

import { sendEntityAction } from '../../../actions/sendAction'
import { addSessionManifest, getManifestSnapshot } from './sessionManifests'

/**
 * Create, attach and detach an Assembly's main manifest, as sponsored
 * transactions through wallet-core's `MANIFEST_*` actions (the creation
 * service's `manifests/create|attach|detach` routes,
 * eve-frontier-go-services#1691). The gateway answers 403 when the signer
 * doesn't own the Assembly, or is neither the manifest's author nor on it,
 * and 409 when the manifest is already attached. Attaching needs only one of
 * those; editing the list needs the author's cap.
 */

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

/**
 * Waits before each read of a new manifest's id, about 15s in all: giving
 * up means the shell has to find the manifest in the Attach list instead.
 */
const CREATED_READ_DELAYS_MS = [0, 1000, 1000, 2000, 3000, 4000, 4000]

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

/**
 * The manifest id in a `ManifestCreated` event's JSON: its `manifest_id`
 * (world-contracts `manifest.move`). Failing that, another field naming the
 * manifest, but never one naming its cap, whose id is a different object.
 */
export function manifestIdFromEvent(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null
  const isId = (value: unknown): value is string =>
    typeof value === 'string' && OBJECT_ID.test(value)
  const fields = json as Record<string, unknown>
  if (isId(fields['manifest_id'])) return fields['manifest_id']
  const named = Object.entries(fields).find(
    ([key, value]) => /manifest/i.test(key) && !/cap/i.test(key) && isId(value),
  )
  return (named?.[1] as string | undefined) ?? null
}

/**
 * Reads the new manifest's id from the `ManifestCreated` event of the create
 * transaction, which the gateway only returns by digest.
 *
 * @throws When the event isn't found, after about 15s of tries
 */
export async function readCreatedManifestId(digest: string): Promise<string> {
  for (const delay of CREATED_READ_DELAYS_MS) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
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
 * The manifest was created, but its id couldn't be read from the create
 * transaction. It is the signer's all the same, and shows in the Attach list
 * once the indexer has its cap: creating it again would make a second one.
 */
export class ManifestIdUnreadError extends Error {
  constructor(
    readonly digest: string,
    readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'ManifestIdUnreadError'
  }
}

/**
 * CREATE MANIFEST: an empty manifest whose cap goes to the signer, who
 * becomes its author. Not attached to anything.
 *
 * @returns The create transaction's output and the new manifest's id
 * @throws {@link ManifestIdUnreadError} when it was created but its id
 *   couldn't be read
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
  // The wallet may change while the create is in flight: its result belongs
  // to the scope it started in, not to whichever one is current after
  const startedIn = getManifestSnapshot().scope
  const output = await sendSponsoredTransaction({
    txAction: SponsoredTransactionActions.MANIFEST_CREATE,
    name: trimmed,
  })
  // A digest alone doesn't mean it ran: a failed execution emits no event
  if (output.executionStatus !== 'success') {
    throw new Error(
      output.executionErrorMessage ??
        `The transaction failed (${output.executionStatus}).`,
    )
  }
  let manifestId: string
  try {
    manifestId = await readCreatedManifestId(output.digest)
  } catch (error) {
    throw new ManifestIdUnreadError(output.digest, error)
  }
  // Nothing on it yet but the shell. Not for a wallet it wasn't created by
  addSessionManifest(startedIn, {
    id: manifestId,
    name: trimmed,
    controllers: 1,
  })
  return { ...output, manifestId }
}

/** ATTACH MANIFEST: makes it the Assembly's main manifest, replacing any.
 * The Policy on-chain now names it; the caller refetches the entity. */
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
  return output
}

/** The manifest was created but attaching it failed. */
export class AttachAfterCreateError extends Error {
  constructor(
    readonly manifestId: string,
    readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'AttachAfterCreateError'
  }
}

/**
 * CREATE AND ATTACH: two transactions, since the new manifest's id is only
 * known from the create transaction's event. Resolves with the attach. If the
 * attach fails, the manifest still exists and shows in the Attach list, and
 * the error is an {@link AttachAfterCreateError}; if its id can't be read, it
 * exists too, and the error is a {@link ManifestIdUnreadError}.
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
  try {
    return await attachManifest({
      entity,
      manifestId,
      sendSponsoredTransaction,
    })
  } catch (error) {
    throw new AttachAfterCreateError(manifestId, error)
  }
}
