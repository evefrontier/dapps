import { type EntityManifest, sameAddress } from '@evefrontier/dapp-kit'

/** A manifest the console knows of. */
export interface Manifest {
  /** Object id */
  id: string
  name: string
  /**
   * Who controls an Assembly it is attached to: its characters plus the
   * shell, counted once. Unknown (null) until the shell is.
   */
  controllers: number | null
  /**
   * True when the wallet is only listed on it: it can attach it, but only the
   * cap holder (its author) edits the list (world-contracts `manifest.move`)
   */
  listedOnly?: boolean
}

/**
 * The manifests the shell can attach: what the chain says it authors, plus
 * those created this session, which the indexer may not show yet. The chain's
 * entry wins when both have one; the rest keep the chain's order, then
 * creation order.
 */
export function mergeManifests(
  fromChain: Manifest[],
  fromSession: Manifest[],
): Manifest[] {
  const seen = new Set(fromChain.map((m) => m.id))
  return [...fromChain, ...fromSession.filter((m) => !seen.has(m.id))]
}

/**
 * The manifest as the console shows it, from what the chain says of it.
 * The count is the shell plus the manifest's controllers: the shell is always
 * a controller, but is not listed on the manifest unless it was added.
 * `shellId` is the Assembly's shell character, as the controllers list
 * resolves it; the count is unknown (null) until it is, since the shell may
 * or may not already be on the manifest. The wallet's other characters are
 * ordinary controllers.
 */
export function fromChain(
  manifest: EntityManifest,
  shellId: string | null | undefined,
): Manifest {
  const shellListed = manifest.characters.some((id) => sameAddress(id, shellId))
  return {
    id: manifest.id,
    name: manifest.name,
    controllers: shellId
      ? manifest.characters.length + (shellListed ? 0 : 1)
      : null,
  }
}

/** One read of the wallet's manifests, as {@link deriveManifests} needs it. */
interface ManifestRead {
  data: EntityManifest[] | undefined
  /** No data yet and a fetch still to come (React Query's `isPending`) */
  pending: boolean
  failed: boolean
}

/** What {@link useManifests} returns. */
export interface ManifestsState {
  owned: Manifest[] | null
  ownedError: boolean
  attached: Manifest | null
  attachedEditable: boolean | null
}

/**
 * The pure part of {@link useManifests}.
 *
 * @param input.enabled - False when the wallet isn't the shell: nothing of the
 *   wallet's own is read, and the attached manifest is not editable
 * @param input.authored - Manifests whose cap the wallet holds
 * @param input.listed - Manifests listing one of the wallet's characters
 * @param input.characterIds - The wallet's characters; undefined until the
 *   directory loads, before which `listed` can't be read at all
 * @param input.shellId - The Assembly's shell character, for the counts (see
 *   {@link fromChain}); null until known
 * @param input.charactersFailed - The directory failed to load, so `listed`
 *   can't be read until it does
 * @param input.session - Manifests created this session, for this wallet
 * @param input.manifestId - The Assembly's main manifest, if any
 * @param input.attachedData - That manifest as read from the chain, if loaded
 */
export function deriveManifests(input: {
  enabled: boolean
  authored: ManifestRead
  listed: ManifestRead
  characterIds: string[] | undefined
  shellId: string | null
  charactersFailed: boolean
  session: Manifest[]
  manifestId: string | null
  attachedData: EntityManifest | null | undefined
}): ManifestsState {
  const {
    enabled,
    authored,
    listed,
    characterIds,
    shellId,
    charactersFailed,
    session,
    manifestId,
    attachedData,
  } = input

  // A disabled query reports no loading, so waiting on the directory, or on
  // a listing that will run once it is there, has to be spelled out. An empty
  // character list disables the listing for good: there is nothing to wait for
  const listingAwaited =
    !listed.data &&
    !charactersFailed &&
    (characterIds === undefined || (characterIds.length > 0 && listed.pending))
  const loading = enabled && (authored.pending || listingAwaited)
  const authoredIds = new Set(authored.data?.map((m) => m.id))
  const owned = loading
    ? null
    : mergeManifests(
        mergeManifests(
          authored.data?.map((m) => fromChain(m, shellId)) ?? [],
          listed.data?.map((m) => ({
            ...fromChain(m, shellId),
            listedOnly: !authoredIds.has(m.id),
          })) ?? [],
        ),
        session,
      )
  const ownedError =
    enabled && (authored.failed || listed.failed || charactersFailed)

  if (!manifestId) {
    return { owned, ownedError, attached: null, attachedEditable: null }
  }
  const known = session.find((m) => m.id === manifestId)
  const attached =
    attachedData && attachedData.id === manifestId
      ? fromChain(attachedData, shellId)
      : (known ?? { id: manifestId, name: 'Manifest', controllers: null })
  // Only the cap holder edits the list. Created this session means the cap
  // went to this wallet, even before the indexer shows it
  const attachedEditable = !enabled
    ? null
    : authoredIds.has(manifestId) || known
      ? true
      : authored.data
        ? false
        : null
  return { owned, ownedError, attached, attachedEditable }
}
