import { useMemo } from 'react'
import { useWalletCharacters } from '../characters/useWalletCharacters'
import { useSmartObject } from '../entity/useSmartObject'
import { useConnection } from '../wallet/useConnection'
import {
  type EntityRole,
  needsWalletCharacters,
  resolveWalletRole,
} from './role'
import { useEntityControllers } from './useEntityControllers'

/**
 * Hook for the connected wallet's role on the selected entity: `shell`,
 * `controller` or `visitor`. See {@link resolveWalletRole}: a wallet's most
 * recent character is the one that counts, as in search and when adding a
 * controller.
 *
 * Without `options.characterId`, the wallet's characters are read from the
 * chain (see {@link useWalletCharacters}), only when they can change the answer: a
 * wallet is connected, it is not the shell's, and the entity has controllers
 * or its cap is parked on a character. Controllers are the access list and
 * the attached manifest's characters. Until they load, the role reads
 * `visitor` with `isLoading` true. If the manifest fails to load, loading
 * ends and `error` is set instead, unless the wallet is the shell, whose role
 * doesn't depend on it.
 *
 * @category Hooks - Access
 * @param options.characterId - The wallet's character id, when the caller knows it
 * @returns
 *   - `role` - The wallet's role
 *   - `characterId` - The wallet's character id, when known
 *   - `isLoading` - True while the manifest or the wallet's characters are loading for this answer
 *   - `error` - The manifest's load error, when the role may be missing a
 *     controller because of it
 */
export function useEntityRole(options: { characterId?: string | null } = {}): {
  role: EntityRole
  characterId: string | null
  isLoading: boolean
  error: Error | null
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

  const needsCharacters = needsWalletCharacters({
    walletAddress,
    entityOwner,
    controllers,
    knownCharacterId,
  })
  const walletCharacters = useWalletCharacters(walletAddress, {
    enabled: needsCharacters,
  })

  return useMemo(() => {
    const { role, characterId, error } = resolveWalletRole({
      walletAddress,
      entityOwner,
      controllers,
      knownCharacterId,
      characters: needsCharacters ? walletCharacters.data : undefined,
      manifestFailed: !!controllersError,
    })
    return {
      role,
      characterId,
      isLoading:
        controllersLoading || (needsCharacters && walletCharacters.isLoading),
      error: error ? controllersError : null,
    }
  }, [
    knownCharacterId,
    needsCharacters,
    walletCharacters.data,
    walletCharacters.isLoading,
    controllersLoading,
    controllersError,
    walletAddress,
    entityOwner,
    controllers,
  ])
}
