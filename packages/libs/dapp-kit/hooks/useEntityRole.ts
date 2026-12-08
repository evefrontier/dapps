import { useMemo } from 'react'
import {
  type EntityRole,
  findCharactersByWallet,
  getEntityRole,
  needsCharacterDirectory,
} from '../utils/role'
import { useCharacterDirectory } from './useCharacterDirectory'
import { useConnection } from './useConnection'
import { useEntityControllers } from './useEntityControllers'
import { useSmartObject } from './useSmartObject'

/**
 * Hook for the connected wallet's role on the selected entity: `shell`,
 * `controller` or `visitor`. See {@link getEntityRole}.
 *
 * Without `options.characterId`, the wallet's character is looked up in the
 * character directory, which is only fetched when it can change the answer: a
 * wallet is connected, it is not the shell's, and the entity has controllers
 * or its cap is parked on a character. Controllers are the access list and
 * the attached manifest's characters. Until they load, the role reads
 * `visitor` with `isLoading` true.
 *
 * @category Hooks - Access
 * @param options.characterId - The wallet's character id, when the caller knows it
 * @returns
 *   - `role` - The wallet's role
 *   - `characterId` - The wallet's character id, when known
 *   - `isLoading` - True while the directory is loading for this answer
 */
export function useEntityRole(options: { characterId?: string | null } = {}): {
  role: EntityRole
  characterId: string | null
  isLoading: boolean
} {
  const { entityOwner } = useSmartObject()
  const { currentAccount } = useConnection()
  const walletAddress = currentAccount?.address ?? null
  const {
    controllers,
    isLoading: controllersLoading,
    error: controllersError,
  } = useEntityControllers()
  const knownCharacterId = options.characterId ?? null

  const needsDirectory = needsCharacterDirectory({
    walletAddress,
    entityOwner,
    controllers,
    knownCharacterId,
  })
  const directory = useCharacterDirectory({ enabled: needsDirectory })

  return useMemo(() => {
    const isLoading =
      controllersLoading ||
      !!controllersError ||
      (needsDirectory && directory.isLoading)

    if (knownCharacterId) {
      return {
        role: getEntityRole({
          walletAddress,
          entityOwner,
          controllers,
          characterId: knownCharacterId,
        }),
        characterId: knownCharacterId,
        isLoading,
      }
    }

    const candidates = needsDirectory
      ? findCharactersByWallet(directory.data ?? [], walletAddress)
      : []

    if (candidates.length === 0) {
      return {
        role: getEntityRole({
          walletAddress,
          entityOwner,
          controllers,
          characterId: null,
        }),
        characterId: null,
        isLoading,
      }
    }

    // A wallet can be bound to multiple characters. Resolve the
    // highest-privilege role across all of them (shell > controller > visitor).
    const ROLE_ORDER: EntityRole[] = ['shell', 'controller', 'visitor']
    let bestIdx = ROLE_ORDER.length - 1
    let bestCharacterId: string | null = null
    for (const { characterId } of candidates) {
      const idx = ROLE_ORDER.indexOf(
        getEntityRole({ walletAddress, entityOwner, controllers, characterId }),
      )
      if (idx < bestIdx) {
        bestIdx = idx
        bestCharacterId = characterId
      }
    }
    return {
      role: ROLE_ORDER[bestIdx] ?? 'visitor',
      characterId: bestCharacterId,
      isLoading,
    }
  }, [
    knownCharacterId,
    needsDirectory,
    directory.data,
    directory.isLoading,
    controllersLoading,
    controllersError,
    walletAddress,
    entityOwner,
    controllers,
  ])
}
