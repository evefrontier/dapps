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
  getManifestSnapshot,
  type Manifest,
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
 * @param shellId - The Assembly's shell character, for the counts (see
 *   {@link fromChain}); null until known
 * @returns
 *   - `owned` - The manifests the wallet can attach, or null while they first
 *     load. When a read fails, what the other reads and this session found
 *   - `ownedError` - Whether a read failed, and `retryOwned` to try again
 *   - `attached` - The Assembly's main manifest, or null. While its details
 *     load it is known by id alone.
 */
export function useManifests(
  enabled = true,
  characters?: CharacterSummary[],
  shellId: string | null = null,
): {
  owned: Manifest[] | null
  ownedError: boolean
  retryOwned: () => void
  attached: Manifest | null
} {
  const { entity, tenant } = useSmartObject()
  const { currentAccount } = useConnection()
  const address = currentAccount?.address ?? null
  useEffect(() => {
    scopeManifests(address ? `${address}:${tenant ?? ''}` : null)
  }, [address, tenant])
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
  const authored = ownedOnChain.data
  const listed = listing.data
  const refetchOwned = ownedOnChain.refetch
  const refetchListing = listing.refetch
  return useMemo(() => {
    const loading =
      enabled &&
      ((!authored && ownedOnChain.isLoading) || (!listed && listing.isLoading))
    const owned = loading
      ? null
      : mergeManifests(
          mergeManifests(
            authored?.map((m) => fromChain(m, shellId)) ?? [],
            listed?.map((m) => fromChain(m, shellId)) ?? [],
          ),
          snapshot.manifests,
        )
    const ownedError = enabled && (ownedOnChain.isError || listing.isError)
    const retryOwned = () => {
      if (ownedOnChain.isError) refetchOwned()
      if (listing.isError) refetchListing()
    }
    if (!manifestId) {
      return { owned, ownedError, retryOwned, attached: null }
    }
    const known = snapshot.manifests.find((m) => m.id === manifestId)
    const attached =
      data && data.id === manifestId
        ? fromChain(data, shellId)
        : (known ?? { id: manifestId, name: 'Manifest', controllers: null })
    return { owned, ownedError, retryOwned, attached }
  }, [
    snapshot,
    manifestId,
    data,
    enabled,
    authored,
    listed,
    shellId,
    ownedOnChain.isLoading,
    ownedOnChain.isError,
    listing.isLoading,
    listing.isError,
    refetchOwned,
    refetchListing,
  ])
}
