import {
  type CharacterSummary,
  useCharacterDirectory,
  useEntityControllers,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import { useMemo } from 'react'

import { buildControllerRows, type ControllerRow } from './controllerRows'

/**
 * {@link buildControllerRows} for the selected entity, with the character
 * directory it needs.
 *
 * @param enabled - False skips the character directory fetch (visitors)
 */
export function useControllerRows(enabled: boolean): {
  /** Null until the shell is known (see {@link buildControllerRows}) */
  rows: ControllerRow[] | null
  /** The shell's character id, when known */
  shellId: string | null
  /** The character directory, once loaded */
  characters: CharacterSummary[] | undefined
  isLoading: boolean
  /** The character directory's or manifest's load error, if any */
  error: Error | null
  /** Fetches the character directory again, e.g. after it failed */
  retryDirectory: () => void
} {
  const { entityOwner } = useSmartObject()
  const {
    controllers,
    isLoading: controllersLoading,
    error: manifestError,
  } = useEntityControllers()
  const directory = useCharacterDirectory({ enabled })
  const refetchDirectory = directory.refetch

  return useMemo(
    () => ({
      ...buildControllerRows(controllers, entityOwner, directory.data),
      characters: directory.data,
      isLoading: directory.isLoading || controllersLoading,
      error: directory.error ?? manifestError,
      retryDirectory: () => {
        void refetchDirectory()
      },
    }),
    [
      controllers,
      controllersLoading,
      entityOwner,
      directory.data,
      directory.isLoading,
      directory.error,
      manifestError,
      refetchDirectory,
    ],
  )
}
