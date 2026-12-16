import {
  type CharacterSummary,
  useCharactersById,
  useEntityControllers,
  useSmartObject,
  useWalletCharacters,
} from '@evefrontier/dapp-kit'
import { useMemo } from 'react'

import { buildControllerRows, type ControllerRow } from './controllerRows'

/**
 * {@link buildControllerRows} for the selected entity, with the characters it
 * needs, read from the chain: the controllers' by id, and the cap-holding
 * wallet's.
 *
 * @param enabled - False skips the character reads (visitors)
 */
export function useControllerRows(enabled: boolean): {
  /** Null until the shell is known (see {@link buildControllerRows}) */
  rows: ControllerRow[] | null
  /** The shell's character id, when known */
  shellId: string | null
  /** The characters the rows show, once loaded */
  characters: CharacterSummary[] | undefined
  isLoading: boolean
  /** The characters' or manifest's load error, if any */
  error: Error | null
} {
  const { entityOwner } = useSmartObject()
  const {
    controllers,
    isLoading: controllersLoading,
    error: manifestError,
  } = useEntityControllers()
  const ids = useMemo(
    () => [
      ...(controllers ?? []),
      ...(entityOwner?.kind === 'character' && entityOwner.holder
        ? [entityOwner.holder]
        : []),
    ],
    [controllers, entityOwner],
  )
  const byId = useCharactersById(ids, { enabled })
  const ownerWallet =
    entityOwner?.kind === 'wallet' ? entityOwner.walletAddress : null
  const owner = useWalletCharacters(ownerWallet, { enabled })

  return useMemo(() => {
    // The wallet's own characters first: the shell is its oldest one, as when
    // it was found in the directory
    const characters =
      byId.data && (!ownerWallet || owner.data)
        ? [...(owner.data ?? []), ...byId.data]
        : undefined
    return {
      ...buildControllerRows(controllers, entityOwner, characters),
      characters,
      isLoading:
        byId.isLoading ||
        (!!ownerWallet && owner.isLoading) ||
        controllersLoading,
      error: byId.error ?? owner.error ?? manifestError,
    }
  }, [
    controllers,
    controllersLoading,
    entityOwner,
    ownerWallet,
    byId.data,
    byId.isLoading,
    byId.error,
    owner.data,
    owner.isLoading,
    owner.error,
    manifestError,
  ])
}
