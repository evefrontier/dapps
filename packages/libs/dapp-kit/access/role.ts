import { normalizeSuiAddress } from '@mysten/sui/utils'
import type { CharacterSummary, EntityOwner } from '../entity/types'

/**
 * What the connected wallet is to an entity:
 * - `shell`: it holds the entity's AccessCap (the contract's `access_cap::Owner`)
 * - `controller`: its character is on the entity's access list
 * - `visitor`: anyone else, including no wallet
 *
 * @category Utilities - Access
 */
export type EntityRole = 'shell' | 'controller' | 'visitor'

/**
 * True when two Sui addresses or object ids are the same, ignoring case and
 * leading zeros.
 *
 * @category Utilities - Access
 */
export function sameAddress(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) return false
  return normalizeSuiAddress(a) === normalizeSuiAddress(b)
}

/**
 * The character bound to a wallet, from the character directory or the
 * wallet's characters (`fetchWalletCharacters`).
 *
 * @category Utilities - Access
 */
export function findCharacterByWallet(
  characters: CharacterSummary[],
  walletAddress: string | null | undefined,
): CharacterSummary | null {
  if (!walletAddress) return null
  return (
    characters.find((character) =>
      sameAddress(character.walletAddress, walletAddress),
    ) ?? null
  )
}

/**
 * The most recently created character bound to a wallet. The directory and
 * `fetchWalletCharacters` are in creation order (oldest first), so it is the
 * last one bound. A wallet can be bound to several characters; this is the one
 * to use for it.
 *
 * @category Utilities - Access
 */
export function findLatestCharacterByWallet(
  characters: CharacterSummary[],
  walletAddress: string | null | undefined,
): CharacterSummary | null {
  const bound = findCharactersByWallet(characters, walletAddress)
  return bound[bound.length - 1] ?? null
}

/**
 * Drops characters that a newer character bound to the same wallet has
 * replaced: of the characters on one wallet, only the most recent (see
 * {@link findLatestCharacterByWallet}) is kept. A character whose wallet is not
 * in `directory` is kept, since there is nothing to compare it with.
 *
 * @category Utilities - Access
 * @param characters - Characters to filter, e.g. search results; order is kept
 * @param directory - The character directory, in creation order
 * @returns `characters` without the replaced ones
 */
export function withoutReplacedCharacters(
  characters: CharacterSummary[],
  directory: CharacterSummary[],
): CharacterSummary[] {
  const latest = new Map<string, string>()
  for (const character of directory) {
    latest.set(
      normalizeSuiAddress(character.walletAddress),
      normalizeSuiAddress(character.characterId),
    )
  }
  return characters.filter((character) => {
    const newest = latest.get(normalizeSuiAddress(character.walletAddress))
    return !newest || newest === normalizeSuiAddress(character.characterId)
  })
}

/**
 * All characters bound to a wallet, from the character directory or the
 * wallet's characters (`fetchWalletCharacters`). A wallet
 * can be bound to more than one character.
 *
 * @category Utilities - Access
 */
export function findCharactersByWallet(
  characters: CharacterSummary[],
  walletAddress: string | null | undefined,
): CharacterSummary[] {
  if (!walletAddress) return []
  return characters.filter((character) =>
    sameAddress(character.walletAddress, walletAddress),
  )
}

const FULL_ADDRESS = /^0x[0-9a-fA-F]{64}$/

/**
 * True for a whole Sui address: 0x and 64 hex digits, ignoring surrounding
 * whitespace.
 *
 * @category Utilities - Access
 */
export function isFullAddress(input: string): boolean {
  return FULL_ADDRESS.test(input.trim())
}

/**
 * True for the roles that manage an entity: the shell and controllers.
 *
 * @category Utilities - Access
 */
export function canManage(role: EntityRole): boolean {
  return role === 'shell' || role === 'controller'
}

/**
 * True when a character already controls the entity: it is the shell, or it
 * is on the access list.
 *
 * @category Utilities - Access
 */
export function isController(
  characterId: string,
  controllers: string[] | null | undefined,
  shellId?: string | null,
): boolean {
  return (
    sameAddress(characterId, shellId) ||
    !!controllers?.some((id) => sameAddress(id, characterId))
  )
}

/**
 * Result of {@link resolveNewController}.
 *
 * @category Utilities - Access
 */
export type NewControllerResult =
  | { ok: true; character: CharacterSummary }
  | {
      ok: false
      /**
       * - `invalidAddress`: not 0x and 64 hex digits
       * - `unknownCharacter`: no character is bound to this wallet
       * - `alreadyController`: the wallet's character is the shell or already
       *   on the list
       */
      error: 'invalidAddress' | 'unknownCharacter' | 'alreadyController'
    }

/**
 * Checks a pasted wallet address before adding its character to an entity's
 * access list. Only a wallet bound to a character is accepted, never a
 * character id; the character id it is bound to is what gets stored.
 *
 * A wallet can be bound to several characters; only the most recent one
 * counts (see {@link findLatestCharacterByWallet}), as in search.
 *
 * @category Utilities - Access
 * @param input - The wallet address as typed or pasted
 * @param characters - The wallet's characters (`fetchWalletCharacters`) or
 *   the character directory
 * @param controllers - The entity's access list (character ids), or null
 * @param shellId - The shell's character id, when known; the shell is
 *   always a controller, so it can't be added again
 */
export function resolveNewController(
  input: string,
  characters: CharacterSummary[],
  controllers: string[] | null | undefined,
  shellId?: string | null,
): NewControllerResult {
  if (!isFullAddress(input)) return { ok: false, error: 'invalidAddress' }
  const character = findLatestCharacterByWallet(characters, input.trim())
  if (!character) return { ok: false, error: 'unknownCharacter' }
  if (isController(character.characterId, controllers, shellId)) {
    return { ok: false, error: 'alreadyController' }
  }
  return { ok: true, character }
}

/** Inputs of {@link getEntityRole}. @category Utilities - Access */
export interface EntityRoleInput {
  /** Connected wallet, or null when none is */
  walletAddress: string | null | undefined
  /** Holder of the entity's AccessCap */
  entityOwner: EntityOwner | null | undefined
  /** The entity's access list (character ids), or null when it has none */
  controllers: string[] | null | undefined
  /** The wallet's character id, when known */
  characterId: string | null | undefined
}

/**
 * Works out the connected wallet's role on an entity. The shell is checked
 * first, so a shell that is also on the access list is still the shell.
 *
 * @category Utilities - Access
 */
export function getEntityRole(input: EntityRoleInput): EntityRole {
  const { walletAddress, entityOwner, controllers, characterId } = input
  if (!walletAddress) return 'visitor'
  if (sameAddress(walletAddress, entityOwner?.walletAddress)) return 'shell'
  if (
    entityOwner?.kind === 'character' &&
    sameAddress(characterId, entityOwner.holder)
  ) {
    return 'shell'
  }
  if (characterId && controllers?.some((id) => sameAddress(id, characterId))) {
    return 'controller'
  }
  return 'visitor'
}

/** Inputs of {@link needsWalletCharacters}. @category Utilities - Access */
export interface WalletCharactersNeedInput {
  walletAddress: string | null | undefined
  entityOwner: EntityOwner | null | undefined
  controllers: string[] | null | undefined
  /** The wallet's character id, when the caller already knows it */
  knownCharacterId: string | null | undefined
}

/**
 * Whether working out the wallet's role needs the wallet's characters (read
 * from the chain, see `fetchWalletCharacters`): only when a wallet is
 * connected, its character isn't known, it isn't the shell's wallet, and the
 * answer could depend on a character (the entity has controllers, or its cap
 * is parked on one).
 *
 * @category Utilities - Access
 */
export function needsWalletCharacters(
  input: WalletCharactersNeedInput,
): boolean {
  const { walletAddress, entityOwner, controllers, knownCharacterId } = input
  return (
    !knownCharacterId &&
    !!walletAddress &&
    !sameAddress(walletAddress, entityOwner?.walletAddress) &&
    (!!controllers?.length || entityOwner?.kind === 'character')
  )
}

/** Inputs of {@link resolveWalletRole}. @category Utilities - Access */
export interface WalletRoleInput {
  walletAddress: string | null | undefined
  entityOwner: EntityOwner | null | undefined
  /** The entity's controllers (access list and attached manifest), or null */
  controllers: string[] | null | undefined
  /** The wallet's character id, when the caller already knows it */
  knownCharacterId: string | null | undefined
  /** The wallet's characters, when they were needed and have loaded */
  characters: CharacterSummary[] | undefined
  /** The attached manifest failed to load, so `controllers` may lack its characters */
  manifestFailed: boolean
}

/**
 * The wallet's role on an entity, and the character it acts as.
 *
 * A wallet can be bound to several characters. It is the shell when any of
 * them holds the entity's cap, since that is ownership. Otherwise only its
 * most recent character counts (see {@link findLatestCharacterByWallet}), as
 * in search and when adding a controller: an older character on the
 * manifest gives the wallet nothing.
 *
 * @category Utilities - Access
 * @returns
 *   - `role` and `characterId` - The role, and the character it was found for
 *   - `error` - True when the manifest failed to load and the wallet isn't the
 *     shell: it may be a controller the console can't see
 */
export function resolveWalletRole(input: WalletRoleInput): {
  role: EntityRole
  characterId: string | null
  error: boolean
} {
  const {
    walletAddress,
    entityOwner,
    controllers,
    knownCharacterId,
    characters,
    manifestFailed,
  } = input
  const roleOf = (characterId: string | null) =>
    getEntityRole({ walletAddress, entityOwner, controllers, characterId })
  const result = (role: EntityRole, characterId: string | null) => ({
    role,
    characterId,
    error: manifestFailed && role !== 'shell',
  })

  if (knownCharacterId) {
    return result(roleOf(knownCharacterId), knownCharacterId)
  }
  const bound = findCharactersByWallet(characters ?? [], walletAddress)
  const holder = bound.find((c) => roleOf(c.characterId) === 'shell')
  if (holder) return result('shell', holder.characterId)
  const latest = bound[bound.length - 1]?.characterId ?? null
  return result(roleOf(latest), latest)
}
