import {
  type CharacterSummary,
  type EntityOwner,
  findCharacterByWallet,
  sameAddress,
} from '@evefrontier/dapp-kit'

/** One row of the Controllers list. */
export interface ControllerRow {
  /** Stable React key */
  key: string
  /** Null for a shell whose character is unknown */
  characterId: string | null
  /** Character name; empty when it has never been named or is unknown */
  name: string
  /** The wallet to show; the character id when the wallet is unknown */
  address: string | null
  isShell: boolean
}

/**
 * The Controllers list as the console shows it: every character on the
 * entity's controllers (its access list and attached manifest), plus the shell. The shell is always
 * a controller; when the list doesn't hold its character (or the entity has
 * no controllers yet), its row is added at the end. The shell's row is
 * never removable.
 *
 * When a wallet holds the cap, its character is found among the wallet's
 * characters, so until they load (or if that fails) any row could be the
 * shell's: the list is unknown rather than one that would offer to remove the
 * shell. A character the world deleted shows by its id, with no name.
 *
 * @param controllers - The entity's controllers (character ids)
 * @param owner - Who holds the entity's AccessCap
 * @param characters - The controllers' characters and the cap-holding
 *   wallet's; undefined until they load
 * @returns
 *   - `rows` - The list to show, or null while the shell is unknown
 *   - `shellId` - The shell's character id: the cap's holder when it is parked
 *     on a character, otherwise the character bound to the holding wallet
 */
export function buildControllerRows(
  controllers: string[] | null | undefined,
  owner: EntityOwner | null,
  characters: CharacterSummary[] | undefined,
): { rows: ControllerRow[] | null; shellId: string | null } {
  if (!characters && owner?.kind !== 'character' && owner?.walletAddress) {
    return { rows: null, shellId: null }
  }
  const characterOf = (id: string) =>
    characters?.find((c) => sameAddress(c.characterId, id))
  const shellId =
    owner?.kind === 'character'
      ? owner.holder
      : (findCharacterByWallet(characters ?? [], owner?.walletAddress)
          ?.characterId ?? null)

  const rows: ControllerRow[] = (controllers ?? []).map((id) => {
    const character = characterOf(id)
    return {
      key: id,
      characterId: id,
      name: character?.name ?? '',
      address: character?.walletAddress || id,
      isShell: sameAddress(id, shellId),
    }
  })

  if (owner && !rows.some((row) => row.isShell)) {
    const address = owner.walletAddress ?? owner.holder
    if (address || shellId) {
      const shellCharacter = shellId ? characterOf(shellId) : undefined
      rows.push({
        key: `shell:${shellId ?? address}`,
        characterId: shellId,
        name: shellCharacter?.name || owner.character?.metadata?.name || '',
        address: address ?? shellId,
        isShell: true,
      })
    }
  }

  return { rows, shellId }
}
