import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../graphql/client', () => ({
  executeGraphQLQuery: vi.fn(),
  getEventsByType: vi.fn(),
  getOwnedObjectsWithJsonByType: vi.fn(),
}))
vi.mock('../../config/worldTypes', () => ({
  getWorldPackageId: () => '0xworld',
  getWorldType: (key: string) => `0xworld::${key}`,
}))

import {
  executeGraphQLQuery,
  getOwnedObjectsWithJsonByType,
} from '../../graphql/client'
import { fetchCharactersById, fetchWalletCharacters } from '../characters'

const addr = (n: number) => `0x${n.toString(16).padStart(64, '0')}`
const WALLET = addr(0xa)
const OTHER_WALLET = addr(0xb)

const component = (kind: string, inner: unknown) => ({
  value: {
    type: { repr: `0x2::component::Component<0x1::${kind}>` },
    json: { name: kind, inner },
  },
})

/** A character entity as multiGetObjects returns it. */
const character = (
  id: string,
  keyId: string,
  name: string,
  wallet: string,
  tenant = 'stillness',
) => ({
  address: id,
  asMoveObject: {
    contents: {
      type: { repr: '0x1::entity::Entity' },
      json: { key: { id: keyId, tenant } },
    },
  },
  dynamicFields: {
    nodes: [
      component('identity::Identity', { tribe_id: '1', owner: wallet }),
      component('metadata::Metadata', { name, description: '', url: '' }),
    ],
  },
})

/** An entity with no Identity component, such as an Assembly. */
const assembly = (id: string) => ({
  ...character(id, '9', 'Gate', WALLET),
  dynamicFields: {
    nodes: [component('metadata::Metadata', { name: 'Gate' })],
  },
})

type Node = ReturnType<typeof character> | null

/**
 * Answers the lookups' GraphQL: live objects from `live`, the last version of
 * deleted ones from `deleted` (in-game id), creation versions from
 * `created`, all in one checkpoint.
 */
function mockChain(
  live: Record<string, Node>,
  deleted: Record<string, string> = {},
  created: Record<string, number> = {},
) {
  vi.mocked(executeGraphQLQuery).mockImplementation(
    async (query: string, variables: Record<string, unknown>) => {
      if (query.includes('multiGetObjects')) {
        const keys = variables['keys'] as { address: string }[]
        return {
          data: {
            multiGetObjects: keys.map(({ address }) => live[address] ?? null),
          },
        }
      }
      const data: Record<string, unknown> = {}
      for (const [name, id] of Object.entries(variables)) {
        const alias = `r${name.slice(2)}`
        if (query.includes('objectVersions')) {
          const keyId = deleted[id as string]
          data[alias] = {
            nodes: keyId
              ? [
                  {
                    asMoveObject: {
                      contents: {
                        type: { repr: '0x1::entity::Entity' },
                        json: { key: { id: keyId } },
                      },
                    },
                  },
                ]
              : [],
          }
        } else {
          const sequence = created[id as string]
          data[alias] = {
            nodes:
              sequence === undefined
                ? []
                : [
                    {
                      effects: {
                        lamportVersion: sequence,
                        checkpoint: { sequenceNumber: 100 },
                      },
                    },
                  ],
          }
        }
      }
      return { data }
    },
  )
}

const queries = () =>
  vi.mocked(executeGraphQLQuery).mock.calls.map(([query]) => query)

beforeEach(() => {
  vi.mocked(executeGraphQLQuery).mockReset()
  vi.mocked(getOwnedObjectsWithJsonByType).mockReset()
})

describe('fetchCharactersById', () => {
  it('reads each character from its components', async () => {
    mockChain({ [addr(1)]: character(addr(1), '42', 'Raudur', WALLET) })

    expect(await fetchCharactersById([addr(1)])).toEqual([
      {
        characterId: addr(1),
        keyId: '42',
        name: 'Raudur',
        walletAddress: WALLET,
      },
    ])
  })

  it('leaves out entities that are not characters, and repeated ids', async () => {
    mockChain({
      [addr(1)]: character(addr(1), '42', 'Raudur', WALLET),
      [addr(2)]: assembly(addr(2)),
    })

    const characters = await fetchCharactersById([addr(1), addr(2), addr(1)])

    expect(characters.map((c) => c.characterId)).toEqual([addr(1)])
  })

  it('leaves out deleted characters unless asked for them', async () => {
    mockChain({}, { [addr(3)]: '7' })

    expect(await fetchCharactersById([addr(3)])).toEqual([])
    expect(await fetchCharactersById([addr(3)], { withDeleted: true })).toEqual(
      [{ characterId: addr(3), keyId: '7', name: '', walletAddress: '' }],
    )
  })

  it('reads many ids in requests small enough for Sui GraphQL', async () => {
    const ids = Array.from({ length: 45 }, (_, i) => addr(i + 1))
    mockChain(
      Object.fromEntries(
        ids.map((id, i) => [id, character(id, String(i), '', WALLET)]),
      ),
    )

    const characters = await fetchCharactersById(ids)

    expect(characters).toHaveLength(45)
    expect(queries()).toHaveLength(3)
  })
})

describe('lookups of more ids than fit one request', () => {
  /** Leaves requests unanswered, so only ones sent in parallel are counted. */
  const neverAnswer = () =>
    vi.mocked(executeGraphQLQuery).mockReturnValue(new Promise(() => {}))
  const ids = Array.from({ length: 100 }, (_, i) => addr(i + 1))

  it('reads characters in parallel requests of 20, within the limit of 21 lookups', () => {
    neverAnswer()
    fetchCharactersById(ids)
    expect(
      vi
        .mocked(executeGraphQLQuery)
        .mock.calls.map(([, variables]) => (variables['keys'] as []).length),
    ).toEqual([20, 20, 20, 20, 20])
  })

  it('reads deleted characters in parallel requests, keeping each id with its own', async () => {
    mockChain({}, Object.fromEntries(ids.map((id, i) => [id, `${i}`])))
    const found = await fetchCharactersById(ids, { withDeleted: true })
    expect(found.map((c) => c.keyId)).toEqual(ids.map((_, i) => `${i}`))
  })
})

describe('fetchWalletCharacters', () => {
  const caps = (entities: string[], endCursor: string | null = null) => ({
    data: {
      address: {
        objects: {
          pageInfo: { hasNextPage: endCursor !== null, endCursor },
          nodes: entities.map((entity, i) => ({
            address: addr(0x100 + i),
            contents: { json: { entity } },
          })),
        },
      },
    },
  })

  it("keeps the caps' characters bound to the wallet", async () => {
    vi.mocked(getOwnedObjectsWithJsonByType).mockResolvedValue(
      caps([addr(1), addr(2), addr(3), addr(4)]),
    )
    mockChain({
      [addr(1)]: character(addr(1), '42', 'Raudur', WALLET, 'utopia'),
      [addr(2)]: assembly(addr(2)),
      [addr(4)]: character(addr(4), '43', 'Someone', OTHER_WALLET, 'utopia'),
    })

    const characters = await fetchWalletCharacters(WALLET, 'utopia')

    expect(characters.map((c) => c.characterId)).toEqual([addr(1)])
    expect(vi.mocked(getOwnedObjectsWithJsonByType).mock.calls[0]?.[1]).toBe(
      '0xworld::core::access_cap::AccessCap',
    )
    // One character needs no ordering
    expect(queries().some((query) => query.includes('transactions'))).toBe(
      false,
    )
  })

  it("leaves out the wallet's characters of other tenants on the tier", async () => {
    vi.mocked(getOwnedObjectsWithJsonByType).mockResolvedValue(
      caps([addr(1), addr(2), addr(3)]),
    )
    mockChain(
      {
        [addr(1)]: character(addr(1), '42', 'Mine', WALLET, 'utopia'),
        [addr(2)]: character(addr(2), '42', 'Newer', WALLET, 'umbra'),
        [addr(3)]: character(addr(3), '44', 'Default', WALLET),
      },
      {},
      { [addr(1)]: 100, [addr(2)]: 200, [addr(3)]: 300 },
    )
    const names = async (tenant?: string) =>
      (await fetchWalletCharacters(WALLET, tenant)).map((c) => c.name)

    expect(await names('utopia')).toEqual(['Mine'])
    expect(await names('umbra')).toEqual(['Newer'])
    expect(await names()).toEqual(['Default'])
  })

  it('orders several characters oldest first, even when created in one checkpoint', async () => {
    vi.mocked(getOwnedObjectsWithJsonByType).mockResolvedValue(
      caps([addr(2), addr(1)]),
    )
    mockChain(
      {
        [addr(1)]: character(addr(1), '42', 'Old', WALLET),
        [addr(2)]: character(addr(2), '43', 'New', WALLET),
      },
      {},
      { [addr(1)]: 100, [addr(2)]: 200 },
    )

    const characters = await fetchWalletCharacters(WALLET)

    expect(characters.map((c) => c.name)).toEqual(['Old', 'New'])
  })

  it('pages through all of the caps', async () => {
    vi.mocked(getOwnedObjectsWithJsonByType)
      .mockResolvedValueOnce(caps([addr(5)], 'next'))
      .mockResolvedValueOnce(caps([addr(1)]))
    mockChain({ [addr(1)]: character(addr(1), '42', 'Raudur', WALLET) })

    const characters = await fetchWalletCharacters(WALLET)

    expect(characters.map((c) => c.characterId)).toEqual([addr(1)])
    expect(vi.mocked(getOwnedObjectsWithJsonByType).mock.calls[1]?.[2]).toEqual(
      { after: 'next' },
    )
  })

  it('throws GraphQL errors', async () => {
    vi.mocked(getOwnedObjectsWithJsonByType).mockResolvedValue(caps([addr(1)]))
    vi.mocked(executeGraphQLQuery).mockResolvedValue({
      errors: [{ message: 'boom' }],
    })

    await expect(fetchWalletCharacters(WALLET)).rejects.toThrow('boom')
  })
})
