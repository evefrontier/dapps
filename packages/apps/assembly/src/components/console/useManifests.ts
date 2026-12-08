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
 * a controller, but is not listed on the manifest unless one of its
 * characters was added. `walletCharacterIds` is every character of the
 * wallet; the count is unknown (null) until they are, since the shell may or
 * may not already be on the manifest.
 */
export function fromChain(
  manifest: EntityManifest,
  walletCharacterIds: string[] | undefined,
): Manifest {
  const shellListed = walletCharacterIds?.some((mine) =>
    manifest.characters.some((id) => sameAddress(id, mine)),
  )
  return {
    id: manifest.id,
    name: manifest.name,
    controllers: walletCharacterIds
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
            authored?.map((m) => fromChain(m, characterIds)) ?? [],
            listed?.map((m) => fromChain(m, characterIds)) ?? [],
          ),
          // Created this session: nothing on it yet but the shell
          snapshot.manifests.map((m) => ({
            ...m,
            controllers: (m.controllers ?? 0) + 1,
          })),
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
        ? { id: data.id, name: data.name, controllers: data.characters.length }
        : (known ?? { id: manifestId, name: 'Manifest', controllers: null })
    return { owned, ownedError, retryOwned, attached }
  }, [
    snapshot,
    manifestId,
    data,
    enabled,
    authored,
    listed,
    characterIds,
    ownedOnChain.isLoading,
    ownedOnChain.isError,
    listing.isLoading,
    listing.isError,
    refetchOwned,
    refetchListing,
  ])
}
