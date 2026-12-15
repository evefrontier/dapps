import {
  abbreviateAddress,
  type CharacterSummary,
  type EntityRole,
  isController,
  sameAddress,
} from '@evefrontier/dapp-kit'
import type { CandidateData, ControllerRowData } from '@eveworld/ui-components'

import { characterCode } from '../../format'
import type { ControllerRow } from './useControllerRows'

/**
 * The Controllers list as the Access tab draws it. When the viewer is the
 * shell, every removable row but the shell's gets Remove, which calls `onRemove` with
 * its character id and label; for anyone else the list is read-only. "You"
 * marks the viewer's character, or the shell row when the viewer is the
 * shell.
 */
export function accessRows(
  rows: ControllerRow[],
  {
    viewerId,
    role,
    onRemove,
    canRemove = () => true,
  }: {
    viewerId: string | null
    role: EntityRole
    onRemove: (characterId: string, label: string) => void
    /** Whether a row's character can be removed; defaults to every row */
    canRemove?: (characterId: string) => boolean
  },
): ControllerRowData[] {
  return rows.map((row) => {
    const label = row.name || 'Unknown character'
    const { characterId } = row
    return {
      key: row.key,
      name: label,
      isShell: row.isShell,
      isYou:
        sameAddress(row.characterId, viewerId) ||
        (row.isShell && role === 'shell'),
      address: abbreviateAddress(row.address ?? ''),
      ...(row.address && { addressTitle: row.address }),
      ...(role === 'shell' &&
        !row.isShell &&
        characterId &&
        canRemove(characterId) && {
          onRemove: () => onRemove(characterId, label),
        }),
    }
  })
}

/**
 * Character lookup results (by name, or by wallet), tagged when already the
 * shell or a controller. Each shows the character's in-game id (`key.id`).
 */
export function candidates(
  results: CharacterSummary[],
  {
    controllers,
    shellId,
    onPick,
  }: {
    controllers: string[] | null | undefined
    shellId: string | null
    onPick: (character: CharacterSummary) => void
  },
): CandidateData[] {
  return results.map((character) => {
    const tag = sameAddress(character.characterId, shellId)
      ? ('Shell' as const)
      : isController(character.characterId, controllers)
        ? ('Controller' as const)
        : undefined
    return {
      id: character.characterId,
      name: character.name || 'Unnamed character',
      code: characterCode(character),
      wallet: abbreviateAddress(character.walletAddress),
      ...(tag && { tag }),
      onPick: () => onPick(character),
    }
  })
}
