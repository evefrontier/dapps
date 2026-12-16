import {
  findCharactersByWallet,
  useConnection,
  useEntityManifest,
  useMemberManifests,
  useOwnedManifests,
  useSmartObject,
  useWalletCharacters,
} from '@evefrontier/dapp-kit'
import { useEffect, useMemo, useSyncExternalStore } from 'react'

import { deriveManifests, type ManifestsState } from './manifestsState'
import {
  confirmManifests,
  getManifestSnapshot,
  manifestScope,
  manifestsFor,
  scopeManifests,
  subscribeManifests,
} from './sessionManifests'

/**
 * The shell's manifests and the one attached to the selected Assembly.
 * The attached one comes from the Assembly's Policy on-chain, so it survives
 * a reload. The owned ones are those whose cap the wallet holds and those
 * listing any of its characters, read from the chain, plus any created this
 * session that it doesn't show yet. Those listing the wallet's characters are
 * found once the characters load (see `useWalletCharacters`).
 *
 * @param enabled - False skips reading the wallet's manifests (for anyone
 *   but the shell, who alone attaches)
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
  const walletCharacters = useWalletCharacters(address, { enabled })
  const characters = walletCharacters.data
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
  const charactersFailed = !characters && walletCharacters.isError
  const retryCharacters = walletCharacters.refetch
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
      if (charactersFailed) void retryCharacters()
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
    retryCharacters,
  ])
}
