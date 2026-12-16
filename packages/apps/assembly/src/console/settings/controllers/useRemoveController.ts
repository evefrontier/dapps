import {
  type CharacterSummary,
  sameAddress,
  useEntityManifest,
  useSmartObject,
} from '@evefrontier/dapp-kit'

import { useSponsoredAction } from '../../../actions/useSponsoredAction'
import type { Manifest } from '../manifest/manifestsState'
import { useRefreshManifests } from '../manifest/refreshManifests'
import { useSettleRoster } from '../manifest/useSettleRoster'
import { removeController } from './controllers'

/**
 * Removing a controller from the attached manifest.
 *
 * @param input.attached - The Assembly's attached manifest, if any
 * @param input.canEdit - The viewer edits the attached manifest's list
 * @param input.characters - The controllers' characters; undefined until they
 *   load
 * @returns
 *   - `canRemove(characterId)` - Whether that controller can be removed
 *   - `remove(characterId, label)` - Removes it
 */
export function useRemoveController({
  attached,
  canEdit,
  characters,
}: {
  attached: Manifest | null
  canEdit: boolean
  characters: CharacterSummary[] | undefined
}): {
  canRemove: (characterId: string) => boolean
  remove: (characterId: string, label: string) => Promise<void> | undefined
} {
  const { entity } = useSmartObject()
  const { run } = useSponsoredAction()
  const refreshAfter = useRefreshManifests()
  const settleRoster = useSettleRoster()
  const manifestCharacters = useEntityManifest().data?.characters

  const keyIdOf = (characterId: string) =>
    characters?.find((c) => sameAddress(c.characterId, characterId))?.keyId

  // Only characters on the attached manifest can be removed from it; a
  // controller from the legacy access list has nothing to remove
  const canRemove = (characterId: string) =>
    canEdit &&
    !!attached &&
    !!keyIdOf(characterId) &&
    // Also on the access list: removing it here would leave its access
    !entity?.controllers?.some((id) => sameAddress(id, characterId)) &&
    !!manifestCharacters?.some((id) => sameAddress(id, characterId))

  const remove = (characterId: string, label: string) => {
    const keyId = keyIdOf(characterId)
    if (!attached || !keyId) return
    return run(
      {
        sending: `Removing ${label}`,
        done: `${label} removed from controllers`,
        failed: `Couldn't remove ${label}`,
      },
      (sendSponsoredTransaction) =>
        removeController({
          manifestId: attached.id,
          keyId,
          sendSponsoredTransaction,
        }),
      {
        refresh: refreshAfter({
          settle: settleRoster(attached.id, characterId, false),
        }),
      },
    )
  }

  return { canRemove, remove }
}
