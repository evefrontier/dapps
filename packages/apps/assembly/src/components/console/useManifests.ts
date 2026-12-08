import {
  type CharacterSummary,
  type EntityManifest,
  findCharactersByWallet,
  sameAddress,
  useConnection,
  useEntityManifest,
  useMemberManifests,
  useOwnedManifests,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import { useEffect, useMemo, useSyncExternalStore } from 'react'

import {
  confirmManifests,
  getManifestSnapshot,
  type Manifest,
  manifestScope,
  manifestsFor,
  mergeManifests,
  scopeManifests,
  subscribeManifests,
} from '../../functions/manifests'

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

/**
 * The shell's manifests and the one attached to the selected Assembly.
 * The attached one comes from the Assembly's Policy on-chain, so it survives
 * a reload. The owned ones are those whose cap the wallet holds and those
 * listing any of its characters, read from the chain, plus any created this
 * session that it doesn't show yet.
 *
 * @param enabled - False skips reading the wallet's manifests (for anyone
 *   but the shell, who alone attaches)
 * @param characters - The character directory, to find the wallet's
 *   characters; manifests listing them are found once it loads
 * @param directory.failed - The directory failed to load
 * @param directory.retry - Fetches it again
 * @param shellId - The Assembly's shell character, for the counts (see
 *   {@link fromChain}); null until known
 * @returns
 *   - `owned` - The manifests the wallet can attach, or null while they first
 *     load. When a read fails, what the other reads and this session found.
 *     Those it is only listed on have `listedOnly`
 *   - `ownedError` - Whether a read failed, and `retryOwned` to try again
 *   - `attached` - The Assembly's main manifest, or null. While its details
 *     load it is known by id alone.
 *   - `attachedEditable` - Whether the wallet authors the attached manifest
 *     and so can edit its list; null while unknown or for anyone but the shell
 */
export function useManifests(
  enabled = true,
  characters?: CharacterSummary[],
  directory: { failed?: boolean; retry?: () => void } = {},
  shellId: string | null = null,
): ManifestsState & { retryOwned: () => void } {
  const { entity, tenant } = useSmartObject()
  const { currentAccount } = useConnection()
  const address = currentAccount?.address ?? null
  const scope = manifestScope(address, tenant)
  useEffect(() => {
    scopeManifests(scope)
  }, [scope])
  const { data } = useEntityManifest()
  const ownedOnChain = useOwnedManifests({ enabled })
  const characterIds = useMemo(
    () =>
      characters
        ? findCharactersByWallet(characters, address).map((c) => c.characterId)
        : undefined,
    [characters, address],
  )
  const listing = useMemberManifests(characterIds, { enabled })
  const snapshot = useSyncExternalStore(subscribeManifests, getManifestSnapshot)
  const manifestId = entity?.manifestId ?? null
  const charactersFailed = !characters && !!directory.failed
  const retryDirectory = directory.retry
  const authoredData = ownedOnChain.data
  useEffect(() => {
    if (authoredData) confirmManifests(new Set(authoredData.map((m) => m.id)))
  }, [authoredData])
  const refetchOwned = ownedOnChain.refetch
  const refetchListing = listing.refetch
  return useMemo(() => {
    const state = deriveManifests({
      enabled,
      authored: {
        data: ownedOnChain.data,
        pending: ownedOnChain.isPending && ownedOnChain.fetchStatus !== 'idle',
        failed: ownedOnChain.isError,
      },
      listed: {
        data: listing.data,
        pending: listing.isPending,
        failed: listing.isError,
      },
      characterIds,
      shellId,
      charactersFailed,
      session: manifestsFor(snapshot, scope),
      manifestId,
      attachedData: data,
    })
    const retryOwned = () => {
      if (ownedOnChain.isError) void refetchOwned()
      if (listing.isError) void refetchListing()
      if (charactersFailed) retryDirectory?.()
    }
    return { ...state, retryOwned }
  }, [
    snapshot,
    scope,
    manifestId,
    data,
    enabled,
    characterIds,
    shellId,
    charactersFailed,
    ownedOnChain.data,
    ownedOnChain.isPending,
    ownedOnChain.fetchStatus,
    ownedOnChain.isError,
    listing.data,
    listing.isPending,
    listing.isError,
    refetchOwned,
    refetchListing,
    retryDirectory,
  ])
}
