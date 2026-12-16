import { normalizeSuiAddress } from '@mysten/sui/utils'
import {
  findLatestCharacterByWallet,
  isFullAddress,
  sameAddress,
  withoutReplacedCharacters,
} from '../access/role'
import { DEFAULT_TENANT, getFenrisIndexerUrl } from '../config/constants'
import { getWorldPackageId, getWorldType } from '../config/worldTypes'
import type { CharacterSummary } from '../entity/types'
import {
  executeGraphQLQuery,
  getEventsByType,
  getOwnedObjectsWithJsonByType,
} from '../graphql/client'
import type { EventNode, GraphQLResponse } from '../graphql/types'

// GraphQL JSON of the Move events read below (world-contracts)
interface CharacterCreatedJson {
  character_id: string
  key?: { id?: string; tenant?: string }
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
 * Builds the list of a tenant's characters from world events: `CharacterCreated`
 * gives the character's wallet, and the latest `MetadataChanged`
 * for that character gives its name. There is no on-chain name index, so the
 * whole list is fetched and searched client-side.
 *
 * @category Utilities - Characters
 * @param tenant - The characters' tenant (tenants can share a tier), and the
 *   tier to use when VITE_EVE_WORLD_TIER is unset. Default stillness.
 * @returns The tenant's characters, in creation order
 * @throws If a GraphQL response has errors
 */
export async function fetchCharacterDirectory(
  tenant: string = DEFAULT_TENANT,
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
    // An event without a key is kept, with an empty `keyId`, so it can be found
    // but not added. Entities always have a key, so `fetchWalletCharacters`
    // needs no such exception
    if (json.key?.tenant && json.key.tenant !== tenant) continue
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
  query SearchCharacters($search: String!, $tenant: String!, $first: Int!, $after: String) {
    worldCharacters(search: $search, tenant: $tenant, first: $first, after: $after) {
      nextCursor
      items {
        objectId
        itemId
        name
        owner
      }
    }
  }
`

/** Most pages one search reads, so a common name can't keep paging */
const MAX_SEARCH_PAGES = 5

interface IndexedCharacter {
  objectId: string
  /** The in-game id (`key.id`), the directory's `keyId` */
  itemId: string
  name: string
  /** The character's wallet; null once the world has deleted it */
  owner: string | null
}

/**
 * Searches characters by name on the Fenris private indexer
 * ({@link getFenrisIndexerUrl}), which matches anywhere in the name,
 * case-insensitively. Like {@link searchCharacters}, a query starting with
 * `0x` matches nothing.
 *
 * @category Utilities - Characters
 * @param query - Search text; the indexer refuses one under three characters
 * @param options.tenant - The characters' tenant. Default stillness.
 * @param options.limit - Maximum number of results. Default 20.
 * @param options.signal - Aborts the request
 * @returns Matching characters, in the indexer's order, with `keyId` from the
 *   indexer's `itemId`. A character that a newer one on its wallet replaces is
 *   left out, even when the newer one's name does not match, as is one the
 *   world deleted. At most five pages of matches are read, so there can be
 *   fewer than `limit` when most matches are left out.
 * @throws If a request fails or a response has errors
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

  const limit = options.limit ?? 20
  const tenant = options.tenant || DEFAULT_TENANT
  const request = { tenant: options.tenant, signal: options.signal }
  const characters: CharacterSummary[] = []
  let after: string | undefined
  let pages = 0
  // Deleted and replaced characters count towards a page, so one page can
  // hold too few
  do {
    const { worldCharacters: page } = await queryIndexer<{
      worldCharacters: { nextCursor: string | null; items: IndexedCharacter[] }
    }>(
      SEARCH_INDEXED_CHARACTERS,
      { search, tenant, first: limit, after },
      request,
    )
    const live = page.items.flatMap(({ objectId, itemId, name, owner }) =>
      owner
        ? [{ characterId: objectId, keyId: itemId, name, walletAddress: owner }]
        : [],
    )
    characters.push(...(await withoutReplacedOnIndexer(live, tenant, request)))
    after = page.nextCursor ?? undefined
    pages++
  } while (after && characters.length < limit && pages < MAX_SEARCH_PAGES)

  return characters.slice(0, limit)
}

/** Sends a query to the Fenris private indexer of the tenant's tier. */
async function queryIndexer<T>(
  query: string,
  variables: Record<string, unknown>,
  options: { tenant: string | undefined; signal: AbortSignal | undefined },
): Promise<T> {
  const response = await fetch(getFenrisIndexerUrl(options.tenant), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: options.signal ?? null,
  })
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`)
  }
  const body = (await response.json()) as GraphQLResponse<T>
  throwOnErrors(body)
  if (!body.data) throw new Error('The indexer returned no data')
  return body.data
}

const INDEXED_CHARACTERS_BY_WALLET = `
  query CharactersByWallet($wallets: [String!]!) {
    worldCharactersByWallet(wallets: $wallets) {
      wallet
      objectId
      tenant
    }
  }
`

/**
 * Drops the characters that a newer one on the same wallet replaces, whether
 * or not the newer one is in `characters`. The indexer lists each wallet's
 * characters but not when they were created, and in-game ids are not always in
 * creation order, so the chain is asked about a wallet with several.
 */
async function withoutReplacedOnIndexer(
  characters: CharacterSummary[],
  tenant: string,
  request: { tenant: string | undefined; signal: AbortSignal | undefined },
): Promise<CharacterSummary[]> {
  if (characters.length === 0) return characters
  const { worldCharactersByWallet: held } = await queryIndexer<{
    worldCharactersByWallet: {
      wallet: string
      objectId: string
      tenant: string
    }[]
  }>(
    INDEXED_CHARACTERS_BY_WALLET,
    { wallets: [...new Set(characters.map((c) => c.walletAddress))] },
    request,
  )

  const idsByWallet = new Map<string, Set<string>>()
  const add = (wallet: string, id: string) => {
    const key = normalizeSuiAddress(wallet)
    const ids = idsByWallet.get(key) ?? new Set()
    idsByWallet.set(key, ids.add(normalizeSuiAddress(id)))
  }
  for (const c of characters) add(c.walletAddress, c.characterId)
  for (const c of held) if (c.tenant === tenant) add(c.wallet, c.objectId)

  const shared = [...idsByWallet.values()].filter((ids) => ids.size > 1)
  if (shared.length === 0) return characters

  const created = await fetchCreationVersions(shared.flatMap((ids) => [...ids]))
  const createdAt = (id: string) => created.get(id) ?? 0
  const replaced = new Set(
    shared.flatMap((ids) => {
      const newest = [...ids].reduce((a, b) =>
        createdAt(b) > createdAt(a) ? b : a,
      )
      return [...ids].filter((id) => id !== newest)
    }),
  )
  return characters.filter(
    (character) => !replaced.has(normalizeSuiAddress(character.characterId)),
  )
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

// Sui GraphQL rejects a request over 5000 bytes, variables included, or with
// more than 21 lookups such as `dynamicFields` (its `maxRichQueries`)
const IDS_PER_REQUEST = 20

const GET_CHARACTER_OBJECTS = `
  query GetCharacterObjects($keys: [ObjectKey!]!) {
    multiGetObjects(keys: $keys) {
      address
      asMoveObject { contents { type { repr } json } }
      dynamicFields(first: 50) {
        nodes { value { ... on MoveValue { type { repr } json } } }
      }
    }
  }
`

interface CharacterObjectNode {
  address: string
  asMoveObject: {
    contents: {
      type: { repr: string }
      json: { key?: { id?: string; tenant?: string } }
    }
  } | null
  dynamicFields: {
    nodes: {
      value: { type: { repr: string }; json: { inner?: unknown } } | null
    }[]
  }
}

const ENTITY_TYPE = /::entity::Entity$/
const COMPONENT_KIND = /::component::Component<0x[0-9a-fA-F]+::(\w+::\w+)/

/** Throws a GraphQL response's errors, if any. */
function throwOnErrors(response: GraphQLResponse<unknown>): void {
  if (response.errors?.length) {
    throw new Error(response.errors.map((e) => e.message).join('; '))
  }
}

/** `items` in runs of at most `size`. */
function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size))
  }
  return result
}

/**
 * Runs one query per id in a single request, each under an alias, for queries
 * Sui GraphQL has no batch form of.
 *
 * @param field - The aliased field, with `$id` where the id goes
 * @returns Each id's `field` result, in order
 */
async function aliasedQuery<T>(ids: string[], field: string): Promise<T[]> {
  const requests = chunks(ids, IDS_PER_REQUEST).map(async (chunk) => {
    const params = chunk.map((_, i) => `$id${i}: SuiAddress!`).join(', ')
    const body = chunk
      .map((_, i) => `r${i}: ${field.split('$id').join(`$id${i}`)}`)
      .join('\n')
    const variables = Object.fromEntries(chunk.map((id, i) => [`id${i}`, id]))
    const response = await executeGraphQLQuery<Record<string, T>>(
      `query Aliased(${params}) {\n${body}\n}`,
      variables,
    )
    throwOnErrors(response)
    return chunk.map((_, i) => response.data?.[`r${i}`] as T)
  })
  return (await Promise.all(requests)).flat()
}

/** A character entity's summary, or null for any other object. */
function parseCharacterObject(
  node: CharacterObjectNode | null,
): CharacterSummary | null {
  const contents = node?.asMoveObject?.contents
  if (!node || !contents || !ENTITY_TYPE.test(contents.type.repr)) return null
  let walletAddress = ''
  let name = ''
  for (const { value } of node.dynamicFields.nodes) {
    const kind = value && COMPONENT_KIND.exec(value.type.repr)?.[1]
    const inner = value?.json.inner as { owner?: string; name?: string }
    if (kind === 'identity::Identity') walletAddress = inner?.owner ?? ''
    if (kind === 'metadata::Metadata') name = inner?.name ?? ''
  }
  if (!walletAddress) return null
  return {
    characterId: node.address,
    keyId: contents.json.key?.id ?? '',
    name,
    walletAddress,
  }
}

/**
 * The in-game id of each deleted object, from its last version on chain.
 * Only the object's own fields survive deletion, not its components, so the
 * name and wallet are lost.
 */
async function fetchDeletedKeyIds(ids: string[]): Promise<Map<string, string>> {
  const versions = await aliasedQuery<{
    nodes: { asMoveObject: CharacterObjectNode['asMoveObject'] }[]
  } | null>(
    ids,
    'objectVersions(last: 2, address: $id) { nodes { asMoveObject { contents { type { repr } json } } } }',
  )
  const keyIds = new Map<string, string>()
  ids.forEach((id, i) => {
    const last = versions[i]?.nodes
      .map((node) => node.asMoveObject?.contents)
      .filter((contents) => contents && ENTITY_TYPE.test(contents.type.repr))
      .pop()
    const keyId = last?.json.key?.id
    if (keyId) keyIds.set(id, keyId)
  })
  return keyIds
}

/** The objects at `ids`, in order; null for one that doesn't exist. */
async function fetchCharacterObjects(
  ids: string[],
): Promise<(CharacterObjectNode | null)[]> {
  const requests = chunks(ids, IDS_PER_REQUEST).map(async (chunk) => {
    const response = await executeGraphQLQuery<{
      multiGetObjects: (CharacterObjectNode | null)[]
    }>(GET_CHARACTER_OBJECTS, {
      keys: chunk.map((address) => ({ address })),
    })
    throwOnErrors(response)
    return chunk.map((_, i) => response.data?.multiGetObjects[i] ?? null)
  })
  return (await Promise.all(requests)).flat()
}

/**
 * Reads characters by object id from the chain: each `Entity`'s in-game id,
 * and the name and wallet from its Metadata and Identity components. Ids that
 * aren't characters are left out.
 *
 * A character the world has deleted (an older character of a wallet that made
 * a new one) can still be listed on a manifest. With `withDeleted`, each one
 * is kept with its in-game id, read from its last version, so it can still be
 * removed, but with an empty name and wallet, which deletion loses.
 *
 * @category Utilities - Characters
 * @param ids - Character object ids; duplicates are read once
 * @param options.withDeleted - Keep deleted characters. Default false.
 * @returns The characters, in the order of `ids`
 * @throws If a GraphQL response has errors
 */
export async function fetchCharactersById(
  ids: string[],
  options: { withDeleted?: boolean } = {},
): Promise<CharacterSummary[]> {
  const unique = [...new Set(ids.map((id) => normalizeSuiAddress(id)))]
  const found = new Map<string, CharacterSummary>()
  const missing: string[] = []
  const nodes = await fetchCharacterObjects(unique)
  unique.forEach((id, i) => {
    const node = nodes[i] ?? null
    const character = parseCharacterObject(node)
    if (character) found.set(id, { ...character, characterId: id })
    else if (!node) missing.push(id)
  })
  if (options.withDeleted && missing.length) {
    for (const [id, keyId] of await fetchDeletedKeyIds(missing)) {
      found.set(id, { characterId: id, keyId, name: '', walletAddress: '' })
    }
  }
  return unique.flatMap((id) => found.get(id) ?? [])
}

/**
 * The version each character was created at, which orders characters by
 * creation. Every creation writes the tier's shared object registry, so a later
 * one always has a higher version, even within one checkpoint. Relies on the
 * Sui endpoint keeping every transaction since genesis, as testnet's does
 * (`serviceConfig.availableRange`); a pruned one would give a later version.
 */
async function fetchCreationVersions(
  ids: string[],
): Promise<Map<string, number>> {
  const first = await aliasedQuery<{
    nodes: { effects: { lamportVersion: number } }[]
  } | null>(
    ids,
    'transactions(first: 1, filter: { affectedObject: $id }) { nodes { effects { lamportVersion } } }',
  )
  const versions = new Map<string, number>()
  ids.forEach((id, i) => {
    const version = first[i]?.nodes[0]?.effects.lamportVersion
    if (version !== undefined) versions.set(id, Number(version))
  })
  return versions
}

/**
 * Reads a wallet's characters from the chain, oldest first, so the last one is
 * the wallet's most recent character (see {@link findLatestCharacterByWallet}).
 *
 * The wallet holds the `AccessCap` of each of its characters, and of its
 * Assemblies; the characters are the caps' entities with an Identity
 * component bound to this wallet. A character the world deleted when the
 * wallet made a new one is left out, though its cap stays in the wallet.
 *
 * @category Utilities - Characters
 * @param walletAddress - The wallet
 * @param tenant - The characters' tenant (tenants can share a tier), and the
 *   tier to use when VITE_EVE_WORLD_TIER is unset. Default stillness.
 * @returns The wallet's characters on the tenant, in creation order
 * @throws If a GraphQL response has errors
 */
export async function fetchWalletCharacters(
  walletAddress: string,
  tenant: string = DEFAULT_TENANT,
): Promise<CharacterSummary[]> {
  const capType = getWorldType('core::access_cap::AccessCap', tenant)
  const entityIds: string[] = []
  let after: string | undefined
  do {
    const response = await getOwnedObjectsWithJsonByType(
      walletAddress,
      capType,
      after ? { after } : {},
    )
    throwOnErrors(response)
    const objects = response.data?.address?.objects
    for (const node of objects?.nodes ?? []) {
      const entity = node.contents?.json['entity']
      if (typeof entity === 'string') entityIds.push(entity)
    }
    after = objects?.pageInfo.hasNextPage
      ? (objects.pageInfo.endCursor ?? undefined)
      : undefined
  } while (after)

  const characters = (await fetchCharacterObjects(entityIds))
    .filter((node) => node?.asMoveObject?.contents.json.key?.tenant === tenant)
    .flatMap((node) => parseCharacterObject(node) ?? [])
    .filter((character) => sameAddress(character.walletAddress, walletAddress))
  if (characters.length < 2) return characters
  const created = await fetchCreationVersions(
    characters.map((character) => character.characterId),
  )
  return characters.sort(
    (a, b) =>
      (created.get(a.characterId) ?? 0) - (created.get(b.characterId) ?? 0),
  )
}
