import { normalizeSuiAddress } from '@mysten/sui/utils'
import {
  findLatestCharacterByWallet,
  isFullAddress,
  sameAddress,
  withoutReplacedCharacters,
} from '../access/role'
import { getFenrisIndexerUrl } from '../config/constants'
import { getWorldPackageId, getWorldType } from '../config/worldTypes'
import type { CharacterSummary } from '../entity/types'
import { getEventsByType } from '../graphql/client'
import type { EventNode, GraphQLResponse } from '../graphql/types'

// GraphQL JSON of the Move events read below (world-contracts)
interface CharacterCreatedJson {
  character_id: string
  key?: { id?: string }
  character_address: string
}
interface MetadataChangedJson {
  entity_id: string
  name: string
}

/** Pages in every event of a type, oldest first. */
async function fetchAllEvents(eventType: string): Promise<EventNode[]> {
  const events: EventNode[] = []
  let after: string | undefined
  do {
    const response = await getEventsByType(eventType, after ? { after } : {})
    if (response.errors?.length) {
      throw new Error(response.errors.map((e) => e.message).join('; '))
    }
    const page = response.data?.events
    if (!page) break
    events.push(...page.nodes)
    after = page.pageInfo.hasNextPage
      ? (page.pageInfo.endCursor ?? undefined)
      : undefined
  } while (after)
  return events
}

/**
 * Builds the list of every character from world events: `CharacterCreated`
 * gives the character's wallet, and the latest `MetadataChanged`
 * for that character gives its name. There is no on-chain name index, so the
 * whole list is fetched and searched client-side.
 *
 * @category Utilities - Characters
 * @param tenant - Tenant whose tier to use when VITE_EVE_WORLD_TIER is unset
 * @returns Every character, in creation order
 * @throws If a GraphQL response has errors
 */
export async function fetchCharacterDirectory(
  tenant?: string,
): Promise<CharacterSummary[]> {
  // TODO(wallet-core): use getWorldType once MetadataChanged is in WORLD_TYPE_KEYS
  const metadataChangedType = `${getWorldPackageId('metadata', tenant)}::metadata::MetadataChanged`
  const [created, renamed] = await Promise.all([
    fetchAllEvents(
      getWorldType('character::identity::CharacterCreated', tenant),
    ),
    fetchAllEvents(metadataChangedType),
  ])

  const names = new Map<string, string>()
  for (const event of renamed) {
    const json = event.contents?.json as MetadataChangedJson | undefined
    if (json) names.set(json.entity_id, json.name)
  }

  const characters: CharacterSummary[] = []
  for (const event of created) {
    const json = event.contents?.json as CharacterCreatedJson | undefined
    if (!json) continue
    characters.push({
      characterId: json.character_id,
      keyId: json.key?.id ?? '',
      name: names.get(json.character_id) ?? '',
      walletAddress: json.character_address,
    })
  }
  return characters
}

const SEARCH_INDEXED_CHARACTERS = `
  query SearchCharacters($search: String!, $tenantId: String, $limit: Int) {
    characters(search: $search, tenantId: $tenantId, limit: $limit) {
      displayName
      characterId
      characterAddress
      itemId
      createdCheckpoint
    }
  }
`

interface IndexedCharacter {
  displayName: string | null
  characterId: string | null
  characterAddress: string | null
  /** The in-game id (`key.id`), the directory's `keyId` */
  itemId: string | null
  /** Checkpoint the character was created in; null when unknown */
  createdCheckpoint: number | null
}

/**
 * Searches characters by name on the Fenris private indexer
 * ({@link getFenrisIndexerUrl}), which matches anywhere in the name,
 * case-insensitively. Like {@link searchCharacters}, a query starting with
 * `0x` matches nothing.
 *
 * @category Utilities - Characters
 * @param query - Search text
 * @param options.tenant - Only characters of this tenant; all tenants if unset
 * @param options.limit - Maximum number of results. Default 20.
 * @param options.signal - Aborts the request
 * @returns Matching characters, in the indexer's order, with `keyId` from the
 *   indexer's `itemId` (empty when it has none). Of several characters on one
 *   wallet, only the most recently created is kept. A character the indexer
 *   has no id or wallet for is left out.
 * @throws If the request fails or the response has errors
 */
export async function searchIndexedCharacters(
  query: string,
  options: {
    tenant?: string | undefined
    limit?: number | undefined
    signal?: AbortSignal | undefined
  } = {},
): Promise<CharacterSummary[]> {
  const search = query.trim()
  if (!search || search.toLowerCase().startsWith('0x')) return []

  const response = await fetch(getFenrisIndexerUrl(options.tenant), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: SEARCH_INDEXED_CHARACTERS,
      variables: {
        search,
        tenantId: options.tenant || null,
        limit: options.limit ?? 20,
      },
    }),
    signal: options.signal ?? null,
  })
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`)
  }
  const body = (await response.json()) as GraphQLResponse<{
    characters: IndexedCharacter[] | null
  }>
  if (body.errors?.length) {
    throw new Error(body.errors.map((e) => e.message).join('; '))
  }

  const complete = (body.data?.characters ?? []).filter(
    (
      character,
    ): character is IndexedCharacter & {
      characterId: string
      characterAddress: string
    } => !!character.characterId && !!character.characterAddress,
  )
  // Several characters can share a wallet; only the newest is the one to use
  const newest = new Map<string, (typeof complete)[number]>()
  for (const character of complete) {
    const wallet = normalizeSuiAddress(character.characterAddress)
    const seen = newest.get(wallet)
    if (
      !seen ||
      (character.createdCheckpoint ?? -1) > (seen.createdCheckpoint ?? -1)
    ) {
      newest.set(wallet, character)
    }
  }
  return complete
    .filter(
      (character) =>
        newest.get(normalizeSuiAddress(character.characterAddress)) ===
        character,
    )
    .map((character) => ({
      characterId: character.characterId,
      keyId: character.itemId ?? '',
      name: character.displayName ?? '',
      walletAddress: character.characterAddress,
    }))
}

/**
 * Checks indexer results ({@link searchIndexedCharacters}) against the
 * character directory, which can know of a newer character on a wallet when
 * the search only found an older one by its name. A result the directory has
 * is kept only when it is its wallet's most recent character, and fills in a
 * missing `keyId` from the directory. A result the directory does not have
 * yet, e.g. a character created after the directory was fetched, is kept as
 * the indexer gave it.
 *
 * @category Utilities - Characters
 * @param results - From {@link searchIndexedCharacters}; order is kept
 * @param directory - From {@link fetchCharacterDirectory}; empty while it
 *   loads, which keeps every result
 * @returns The results that no newer character replaces
 */
export function resolveIndexedCharacters(
  results: CharacterSummary[],
  directory: CharacterSummary[],
): CharacterSummary[] {
  if (results.length === 0) return results
  const known = new Map<string, CharacterSummary>()
  for (const character of directory) {
    known.set(normalizeSuiAddress(character.characterId), character)
  }
  const current = new Set(
    withoutReplacedCharacters(directory, directory).map((character) =>
      normalizeSuiAddress(character.characterId),
    ),
  )
  const resolved: CharacterSummary[] = []
  for (const result of results) {
    const id = normalizeSuiAddress(result.characterId)
    const entry = known.get(id)
    if (!entry) {
      resolved.push(result)
      continue
    }
    if (
      !current.has(id) ||
      !sameAddress(entry.walletAddress, result.walletAddress)
    ) {
      continue
    }
    resolved.push({ ...result, keyId: result.keyId || entry.keyId })
  }
  return resolved
}

/**
 * Searches characters by name, case-insensitively, with prefix matches first.
 * A query that is a whole wallet address (0x and 64 hex digits) instead
 * returns the most recent character bound to that wallet. Any other query starting with
 * `0x` matches nothing: a partial address is not searched, it is entered in
 * full. A wallet can be bound to several characters; only the most recent is
 * returned, for a name search as for a wallet: an older character's name does
 * not match.
 *
 * @category Utilities - Characters
 * @param characters - From {@link fetchCharacterDirectory}
 * @param query - Search text, or a full wallet address
 * @param limit - Maximum number of results
 * @returns Matching characters
 */
export function searchCharacters(
  characters: CharacterSummary[],
  query: string,
  limit = 20,
): CharacterSummary[] {
  return matchCharacters(
    withoutReplacedCharacters(characters, characters),
    query,
    limit,
  )
}

/**
 * {@link searchCharacters} over a directory already reduced to each wallet's
 * most recent character ({@link withoutReplacedCharacters}), so a caller that
 * searches the same directory repeatedly filters it once.
 *
 * @internal
 */
export function matchCharacters(
  characters: CharacterSummary[],
  query: string,
  limit = 20,
): CharacterSummary[] {
  if (isFullAddress(query)) {
    const latest = findLatestCharacterByWallet(characters, query.trim())
    return latest ? [latest].slice(0, limit) : []
  }
  const needle = query.trim().toLowerCase()
  if (!needle || needle.startsWith('0x')) return []

  const prefix: CharacterSummary[] = []
  const contains: CharacterSummary[] = []
  for (const character of characters) {
    const index = character.name.toLowerCase().indexOf(needle)
    if (index === 0) prefix.push(character)
    else if (index > 0) contains.push(character)
  }
  return [...prefix, ...contains].slice(0, limit)
}
