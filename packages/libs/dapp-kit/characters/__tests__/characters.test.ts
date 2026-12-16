import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../graphql/client', () => ({
  executeGraphQLQuery: vi.fn(),
  getEventsByType: vi.fn(),
}))

import { FENRIS_INDEXER_URL } from '../../config/constants'
import type { CharacterSummary } from '../../entity/types'
import { executeGraphQLQuery, getEventsByType } from '../../graphql/client'
import {
  fetchCharacterDirectory,
  resolveIndexedCharacters,
  searchCharacters,
  searchIndexedCharacters,
} from '../characters'

// ============================================================================
// GraphQL client mock helpers
// ============================================================================

const eventsPage = (jsons: unknown[], endCursor: string | null = null) => ({
  data: {
    events: {
      pageInfo: { hasNextPage: endCursor !== null, endCursor },
      nodes: jsons.map((json, i) => ({
        sequenceNumber: i,
        timestamp: null,
        contents: { json },
      })),
    },
  },
})

const created = (id: string, wallet: string) => ({
  character_id: id,
  key: { id: '1', tenant: 'stillness' },
  character_address: wallet,
})

const renamed = (id: string, name: string) => ({
  entity_id: id,
  entity_key: { id: '1', tenant: 'test' },
  name,
  description: '',
  url: '',
})

/** Answers getEventsByType per event type; each type's pages keyed by cursor. */
function mockEvents(pages: {
  created: Record<string, unknown>
  renamed: Record<string, unknown>
}) {
  vi.mocked(getEventsByType).mockImplementation(async (eventType, options) => {
    const source = eventType.endsWith('::identity::CharacterCreated')
      ? pages.created
      : pages.renamed
    return source[options?.after ?? ''] as Awaited<
      ReturnType<typeof getEventsByType>
    >
  })
}

// ============================================================================
// fetchCharacterDirectory
// ============================================================================

describe('fetchCharacterDirectory', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
  })

  afterEach(() => {
    vi.mocked(getEventsByType).mockReset()
    vi.unstubAllEnvs()
  })

  it('joins characters with their latest name across pages', async () => {
    mockEvents({
      created: {
        '': eventsPage([created('0xc1', '0xw1')], 'c1'),
        c1: eventsPage([created('0xc2', '0xw2')]),
      },
      renamed: {
        '': eventsPage([renamed('0xc1', 'Old Name')], 'r1'),
        r1: eventsPage([renamed('0xc1', 'New Name')]),
      },
    })

    expect(await fetchCharacterDirectory()).toEqual([
      {
        characterId: '0xc1',
        name: 'New Name',
        keyId: '1',
        walletAddress: '0xw1',
      },
      {
        characterId: '0xc2',
        name: '',
        keyId: '1',
        walletAddress: '0xw2',
      },
    ])
  })

  it("reads the in-game id from the event's key, empty when it has none", async () => {
    const { key: _key, ...withoutKey } = created('0xc2', '0xw2')
    mockEvents({
      created: {
        '': eventsPage([
          { ...created('0xc1', '0xw1'), key: { id: '2112000164' } },
          withoutKey,
        ]),
      },
      renamed: { '': eventsPage([]) },
    })

    const characters = await fetchCharacterDirectory()

    expect(characters.map((c) => c.keyId)).toEqual(['2112000164', ''])
  })

  it('leaves out characters of other tenants on the tier', async () => {
    mockEvents({
      created: {
        '': eventsPage([
          created('0xc1', '0xw1'),
          { ...created('0xc2', '0xw1'), key: { id: '1', tenant: 'utopia' } },
          { ...created('0xc3', '0xw1'), key: { id: '1', tenant: 'umbra' } },
        ]),
      },
      renamed: { '': eventsPage([]) },
    })
    const ids = async (tenant?: string) =>
      (await fetchCharacterDirectory(tenant)).map((c) => c.characterId)

    expect(await ids('utopia')).toEqual(['0xc2'])
    expect(await ids()).toEqual(['0xc1'])
  })

  it('ignores metadata of entities that are not characters', async () => {
    mockEvents({
      created: { '': eventsPage([created('0xc1', '0xw1')]) },
      renamed: { '': eventsPage([renamed('0xassembly', 'My Gate')]) },
    })

    const characters = await fetchCharacterDirectory()

    expect(characters.map((c) => c.characterId)).toEqual(['0xc1'])
  })

  it('resolves both event types for the world tier', async () => {
    mockEvents({
      created: { '': eventsPage([]) },
      renamed: { '': eventsPage([]) },
    })

    await fetchCharacterDirectory()

    const types = vi.mocked(getEventsByType).mock.calls.map(([type]) => type)
    expect(types).toEqual([
      expect.stringMatching(/^0x[0-9a-f]{64}::identity::CharacterCreated$/),
      expect.stringMatching(/^0x[0-9a-f]{64}::metadata::MetadataChanged$/),
    ])
  })

  it('throws on GraphQL errors', async () => {
    vi.mocked(getEventsByType).mockResolvedValue({
      errors: [{ message: 'boom' }],
    } as Awaited<ReturnType<typeof getEventsByType>>)

    await expect(fetchCharacterDirectory()).rejects.toThrow('boom')
  })
})

// ============================================================================
// searchCharacters
// ============================================================================

const WALLET_A = `0x${'a1'.repeat(32)}`
const WALLET_B = `0x${'b2'.repeat(32)}`
const CHAR_A = `0x${'c3'.repeat(32)}`
const CHAR_B = `0x${'d4'.repeat(32)}`

const characters: CharacterSummary[] = [
  {
    characterId: CHAR_A,
    name: 'Nova Prime',
    keyId: '1',
    walletAddress: WALLET_A,
  },
  {
    characterId: CHAR_B,
    name: 'Supernova',
    keyId: '1',
    walletAddress: WALLET_B,
  },
  {
    characterId: `0x${'e5'.repeat(32)}`,
    name: '',
    keyId: '1',
    walletAddress: `0x${'f6'.repeat(32)}`,
  },
]

describe('searchCharacters', () => {
  it('matches names case-insensitively, prefix matches first', () => {
    expect(searchCharacters(characters, 'NOVA').map((c) => c.name)).toEqual([
      'Nova Prime',
      'Supernova',
    ])
  })

  it('ignores surrounding whitespace', () => {
    expect(searchCharacters(characters, '  prime ')).toEqual([characters[0]])
  })

  it('never matches a partial address or a character id', () => {
    expect(searchCharacters(characters, '0xA1A1')).toEqual([])
    expect(searchCharacters(characters, CHAR_A)).toEqual([])
  })

  it('returns the character bound to a full wallet address', () => {
    expect(searchCharacters(characters, WALLET_B)).toEqual([characters[1]])
    expect(searchCharacters(characters, `  ${WALLET_B}  `)).toEqual([
      characters[1],
    ])
  })

  it('matches a wallet address ignoring case', () => {
    expect(
      searchCharacters(characters, `0x${WALLET_A.slice(2).toUpperCase()}`),
    ).toEqual([characters[0]])
  })

  it('returns only the most recent character bound to the wallet', () => {
    const shared: CharacterSummary[] = [
      ...characters,
      {
        characterId: `0x${'77'.repeat(32)}`,
        name: 'Alt',
        keyId: '1',
        walletAddress: WALLET_A,
      },
    ]
    expect(searchCharacters(shared, WALLET_A).map((c) => c.name)).toEqual([
      'Alt',
    ])
    expect(searchCharacters(shared, WALLET_A, 0)).toEqual([])
  })

  it("finds a name only on its wallet's most recent character", () => {
    const older: CharacterSummary = {
      characterId: `0x${'71'.repeat(32)}`,
      name: 'Raudur',
      keyId: '2112000427',
      walletAddress: WALLET_A,
    }
    const newer: CharacterSummary = {
      characterId: `0x${'72'.repeat(32)}`,
      name: 'Raudur',
      keyId: '2112000437',
      walletAddress: WALLET_A,
    }
    expect(searchCharacters([older, ...characters, newer], 'ra')).toEqual([
      newer,
    ])
    // A replaced character's old name no longer matches
    expect(
      searchCharacters([older, { ...newer, name: 'Renamed' }], 'raud'),
    ).toEqual([])
  })

  it('returns nothing for a wallet with no character', () => {
    expect(searchCharacters(characters, `0x${'99'.repeat(32)}`)).toEqual([])
  })

  it('searches only names, not addresses without the 0x prefix', () => {
    expect(searchCharacters(characters, 'a1a1')).toEqual([])
  })

  it('returns nothing for an empty query', () => {
    expect(searchCharacters(characters, '   ')).toEqual([])
  })

  it('caps the number of results', () => {
    expect(searchCharacters(characters, 'nova', 1)).toHaveLength(1)
  })
})

// ============================================================================
// searchIndexedCharacters
// ============================================================================

describe('searchIndexedCharacters', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    fetchMock.mockReset()
    vi.mocked(executeGraphQLQuery).mockReset()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  const respond = (body: unknown, ok = true, status = 200) =>
    fetchMock.mockResolvedValue({ ok, status, json: async () => body })

  /** A creation, by its version; all are in one checkpoint. */
  const createdAt = (lamportVersion: number) => ({
    nodes: [
      { effects: { lamportVersion, checkpoint: { sequenceNumber: 100 } } },
    ],
  })

  const sentBody = () => JSON.parse(fetchMock.mock.calls[0]?.[1].body)

  it('maps indexer characters to summaries', async () => {
    respond({
      data: {
        worldCharactersByWallet: [],
        worldCharacters: {
          items: [
            {
              name: 'Grauz',
              objectId: '0xc1',
              owner: '0xw1',
              itemId: '1',
            },
            { name: '', objectId: '0xc2', owner: '0xw2', itemId: '2' },
          ],
        },
      },
    })

    await expect(searchIndexedCharacters('rau')).resolves.toEqual([
      { characterId: '0xc1', keyId: '1', name: 'Grauz', walletAddress: '0xw1' },
      { characterId: '0xc2', keyId: '2', name: '', walletAddress: '0xw2' },
    ])
    expect(fetchMock.mock.calls[0]?.[0]).toBe(FENRIS_INDEXER_URL)
  })

  it('sends the trimmed query, tenant and limit', async () => {
    respond({ data: { worldCharacters: { items: [] } } })

    await searchIndexedCharacters('  rau ', { tenant: 'stillness', limit: 8 })

    expect(sentBody().variables).toEqual({
      search: 'rau',
      tenant: 'stillness',
      first: 8,
    })
  })

  it('searches the default tenant when none is given', async () => {
    respond({ data: { worldCharacters: { items: [] } } })

    await searchIndexedCharacters('rau')

    expect(sentBody().variables).toEqual({
      search: 'rau',
      tenant: 'stillness',
      first: 20,
    })
  })

  it("uses the indexer of the tenant's world tier", async () => {
    respond({ data: { worldCharacters: { items: [] } } })

    await searchIndexedCharacters('rau', { tenant: 'utopia' })

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://sui-indexer.uat.priv.evefrontier.com/graphql',
    )
  })

  it('uses VITE_EVE_WORLD_TIER over the tenant', async () => {
    vi.stubEnv('VITE_EVE_WORLD_TIER', 'test')
    respond({ data: { worldCharacters: { items: [] } } })

    await searchIndexedCharacters('rau', { tenant: 'stillness' })

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://sui-indexer.test.priv.evefrontier.com/graphql',
    )
  })

  it('uses VITE_FENRIS_INDEXER_URL when set', async () => {
    vi.stubEnv('VITE_FENRIS_INDEXER_URL', 'http://localhost:9000/graphql')
    respond({ data: { worldCharacters: { items: [] } } })

    await searchIndexedCharacters('rau')

    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:9000/graphql')
  })

  it('never sends an empty query or an address', async () => {
    await expect(searchIndexedCharacters('   ')).resolves.toEqual([])
    await expect(searchIndexedCharacters('0xA1A1')).resolves.toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws on GraphQL errors', async () => {
    respond({ errors: [{ message: 'bad search' }] })

    await expect(searchIndexedCharacters('rau')).rejects.toThrow('bad search')
  })

  it('throws on an HTTP error', async () => {
    respond({}, false, 502)

    await expect(searchIndexedCharacters('rau')).rejects.toThrow('502')
  })

  it('leaves out a character with no owner, which the world deleted', async () => {
    respond({
      data: {
        worldCharactersByWallet: [],
        worldCharacters: {
          items: [
            {
              name: 'Deleted',
              objectId: '0xc1',
              owner: null,
              itemId: '1',
            },
            {
              name: 'Raudur',
              objectId: '0xc3',
              owner: '0xw3',
              itemId: '3',
            },
          ],
        },
      },
    })

    await expect(searchIndexedCharacters('rau')).resolves.toEqual([
      {
        characterId: '0xc3',
        keyId: '3',
        name: 'Raudur',
        walletAddress: '0xw3',
      },
    ])
  })

  const live = (objectId: string) => ({
    name: 'Raudur',
    objectId,
    owner: objectId.replace('0xc', '0xa'),
    itemId: '1',
  })
  const deleted = (objectId: string) => ({ ...live(objectId), owner: null })

  it('reads further pages until the limit is filled with live characters', async () => {
    const pages: Record<string, unknown> = {
      '': { nextCursor: 'p2', items: [deleted('0xc1'), deleted('0xc2')] },
      p2: { nextCursor: 'p3', items: [live('0xc3')] },
      p3: { nextCursor: 'p4', items: [live('0xc4'), live('0xc5')] },
    }
    fetchMock.mockImplementation(async (_url, init) => {
      const { variables } = JSON.parse(init.body)
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: variables.wallets
            ? { worldCharactersByWallet: [] }
            : { worldCharacters: pages[variables.after ?? ''] },
        }),
      }
    })

    const results = await searchIndexedCharacters('rau', { limit: 2 })

    expect(results.map((c) => c.characterId)).toEqual(['0xc3', '0xc4'])
    expect(
      fetchMock.mock.calls
        .map(([, init]) => JSON.parse(init.body).variables)
        .filter((variables) => 'search' in variables),
    ).toEqual([
      { search: 'rau', tenant: 'stillness', first: 2 },
      { search: 'rau', tenant: 'stillness', first: 2, after: 'p2' },
      { search: 'rau', tenant: 'stillness', first: 2, after: 'p3' },
    ])
  })

  it('reads five pages at most', async () => {
    respond({
      data: {
        worldCharacters: { nextCursor: 'more', items: [deleted('0xc1')] },
      },
    })

    await expect(searchIndexedCharacters('rau')).resolves.toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(5)
  })

  it("takes the in-game id from the indexer's itemId", async () => {
    respond({
      data: {
        worldCharactersByWallet: [],
        worldCharacters: {
          items: [
            {
              name: 'Raudur',
              objectId: '0xc1',
              owner: '0xw1',
              itemId: '2112112313',
            },
          ],
        },
      },
    })

    await expect(searchIndexedCharacters('rau')).resolves.toEqual([
      {
        characterId: '0xc1',
        keyId: '2112112313',
        name: 'Raudur',
        walletAddress: '0xw1',
      },
    ])
    expect(sentBody().query).toContain('itemId')
  })

  /** Answers the name search with `found`, the wallet lookup with `held`. */
  const mockIndexer = (
    found: { objectId: string; owner: string }[],
    held: { wallet: string; objectId: string; tenant?: string }[],
  ) =>
    fetchMock.mockImplementation(async (_url, init) => ({
      ok: true,
      status: 200,
      json: async () => ({
        data: JSON.parse(init.body).query.includes('worldCharactersByWallet')
          ? {
              worldCharactersByWallet: held.map((character) => ({
                tenant: 'stillness',
                ...character,
              })),
            }
          : {
              worldCharacters: {
                nextCursor: null,
                items: found.map((character) => ({
                  name: 'Raudur',
                  itemId: '1',
                  ...character,
                })),
              },
            },
      }),
    }))

  const mockCreated = (versions: Record<string, number>) =>
    vi
      .mocked(executeGraphQLQuery)
      .mockImplementation(async (_query, variables) => ({
        data: Object.fromEntries(
          Object.values(variables as Record<string, string>).map((id, i) => [
            `r${i}`,
            createdAt(versions[id]!),
          ]),
        ),
      }))

  const OLD = `0x${'71'.repeat(32)}`
  const NEW = `0x${'72'.repeat(32)}`
  const OTHER = `0x${'73'.repeat(32)}`

  it("keeps only each wallet's most recently created character", async () => {
    mockIndexer(
      [
        { objectId: OLD, owner: WALLET_A },
        { objectId: OTHER, owner: WALLET_B },
        { objectId: NEW, owner: WALLET_A.toUpperCase().replace('0X', '0x') },
      ],
      [
        { wallet: WALLET_A, objectId: NEW },
        { wallet: WALLET_A, objectId: OLD },
        { wallet: WALLET_B, objectId: OTHER },
      ],
    )
    mockCreated({ [OLD]: 100, [NEW]: 200 })

    const results = await searchIndexedCharacters('rau')
    expect(results.map((c) => c.characterId)).toEqual([OTHER, NEW])
  })

  it('drops a character replaced by one the name search did not find', async () => {
    mockIndexer(
      [
        { objectId: OLD, owner: WALLET_A },
        { objectId: OTHER, owner: WALLET_B },
      ],
      [
        { wallet: WALLET_A, objectId: OLD },
        { wallet: WALLET_A, objectId: NEW },
        { wallet: WALLET_B, objectId: OTHER },
      ],
    )
    mockCreated({ [OLD]: 100, [NEW]: 200 })

    const results = await searchIndexedCharacters('rau')
    expect(results.map((c) => c.characterId)).toEqual([OTHER])
  })

  it("ignores the wallet's characters of another tenant", async () => {
    mockIndexer(
      [{ objectId: OLD, owner: WALLET_A }],
      [
        { wallet: WALLET_A, objectId: OLD },
        { wallet: WALLET_A, objectId: NEW, tenant: 'other' },
      ],
    )

    await expect(searchIndexedCharacters('rau')).resolves.toHaveLength(1)
    expect(executeGraphQLQuery).not.toHaveBeenCalled()
  })

  it('reads nothing from the chain when every wallet has one character', async () => {
    mockIndexer(
      [
        { objectId: OLD, owner: WALLET_A },
        { objectId: OTHER, owner: WALLET_B },
      ],
      [
        { wallet: WALLET_A, objectId: OLD },
        { wallet: WALLET_B, objectId: OTHER },
      ],
    )

    await expect(searchIndexedCharacters('rau')).resolves.toHaveLength(2)
    expect(executeGraphQLQuery).not.toHaveBeenCalled()
  })
})

// ============================================================================
// resolveIndexedCharacters
// ============================================================================

describe('resolveIndexedCharacters', () => {
  const older: CharacterSummary = {
    characterId: `0x${'71'.repeat(32)}`,
    keyId: '2112000427',
    name: 'Raudur',
    walletAddress: WALLET_A,
  }
  const newer: CharacterSummary = {
    characterId: `0x${'72'.repeat(32)}`,
    keyId: '2112000437',
    name: 'Raudur',
    walletAddress: WALLET_A,
  }
  const directory = [older, ...characters, newer]
  const fromIndexer = (character: CharacterSummary): CharacterSummary => ({
    ...character,
    keyId: '',
  })

  it("keeps each wallet's newest character, with its in-game id", () => {
    expect(
      resolveIndexedCharacters(
        [fromIndexer(older), fromIndexer(newer)],
        directory,
      ),
    ).toEqual([newer])
  })

  it('keeps the indexer order and name', () => {
    const renamed = { ...fromIndexer(characters[1]!), name: 'Supernova II' }
    expect(
      resolveIndexedCharacters([renamed, fromIndexer(newer)], directory),
    ).toEqual([{ ...renamed, keyId: '1' }, newer])
  })

  it('keeps a character the directory does not have yet, as given', () => {
    // Created after the directory was fetched: newer than any it knows of
    const unseen = {
      ...newer,
      characterId: `0x${'73'.repeat(32)}`,
      keyId: '2112000500',
    }
    expect(resolveIndexedCharacters([unseen], directory)).toEqual([unseen])
  })

  it("keeps the indexer's in-game id over the directory's", () => {
    const withItemId = { ...newer, keyId: '999' }
    expect(resolveIndexedCharacters([withItemId], directory)).toEqual([
      withItemId,
    ])
  })

  it('leaves out a character whose wallet does not match the directory', () => {
    const moved = { ...fromIndexer(newer), walletAddress: WALLET_B }
    expect(resolveIndexedCharacters([moved], directory)).toEqual([])
  })

  it('matches ids ignoring case and leading zeros', () => {
    const upper = {
      ...fromIndexer(newer),
      characterId: newer.characterId.toUpperCase().replace('0X', '0x'),
    }
    expect(resolveIndexedCharacters([upper], directory)).toEqual([
      { ...upper, keyId: newer.keyId },
    ])
  })

  it('keeps every result while the directory is empty', () => {
    expect(
      resolveIndexedCharacters([fromIndexer(older), fromIndexer(newer)], []),
    ).toEqual([fromIndexer(older), fromIndexer(newer)])
  })
})
