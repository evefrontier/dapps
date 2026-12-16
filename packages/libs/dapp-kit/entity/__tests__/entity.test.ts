import { afterEach, describe, expect, it, vi } from 'vitest'
import { gridSummary } from '../../grid/grid'
import type { RawEntity } from '../entity'
import {
  fetchEntity,
  fetchEntityOwner,
  fetchManifest,
  fetchManifestsListing,
  fetchOwnedManifests,
  isEntity,
  parseEntity,
  resetManifestListingIndex,
} from '../entity'
import testnetInventoryEntity from './fixtures/entity.inventory.testnet.json'
import testnetEntity from './fixtures/entity.testnet.json'

// Real GetEntity response for a dev-deployment entity on testnet
const ENTITY_ID =
  '0x08c7bf9636c37ecff92482a62340e5a1a2e8561da687a1c0a6e97758e67ae331'
const PKG = '0x0a4f1548929e834800da94990c419bc1ca63a836eeed517aada08788e2f00bca'

// ============================================================================
// Fetch mock helpers
// ============================================================================

type Responder = (variables: Record<string, unknown>) => unknown

/** Stubs fetch, answering each GraphQL operation by its name. */
function mockGraphql(responders: Record<string, Responder>) {
  const fetchMock = vi.fn(async (_url: string, init: { body: string }) => {
    const { query, variables } = JSON.parse(init.body)
    const operation = Object.keys(responders).find((name) =>
      query.includes(`query ${name}(`),
    )
    if (!operation) throw new Error(`Unexpected query: ${query}`)
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve(responders[operation]!(variables)),
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const page = (nodes: unknown[], endCursor: string | null = null) => ({
  pageInfo: { hasNextPage: endCursor !== null, endCursor },
  nodes,
})

const tableRef = (nodes: unknown[], endCursor: string | null = null) => ({
  asAddress: { addressAt: { dynamicFields: page(nodes, endCursor) } },
})

function componentNode(
  id: string,
  kind: string,
  inner: unknown,
  extra: { name?: string | null; sections?: unknown; items?: unknown } = {},
) {
  return {
    contents: {
      name: {
        type: { repr: `${PKG}::entity::ComponentKey` },
        json: { pos0: id },
      },
      value: {
        type: { repr: `${PKG}::component::Component<0xabc::${kind}>` },
        json: { version: '1', inner, name: extra.name ?? null },
        sections: extra.sections ?? null,
        items: extra.items ?? null,
      },
    },
  }
}

function entityResponse(
  id: string,
  nodes: unknown[],
  endCursor: string | null = null,
  json: Record<string, unknown> = {},
) {
  return {
    data: {
      latestVersion: { nodes: [{ version: 7 }] },
      object: {
        asMoveObject: {
          contents: {
            type: { repr: `${PKG}::entity::Entity` },
            json: {
              id,
              version: '1',
              key: { id: '42', tenant: 'test' },
              access_cap_id: null,
              component_ids: { contents: [] },
              ...json,
            },
          },
        },
        dynamicFields: page(nodes, endCursor),
      },
    },
  }
}

const NO_OBJECT = { data: { latestVersion: { nodes: [] }, object: null } }

afterEach(() => {
  vi.unstubAllGlobals()
})

// ============================================================================
// fetchEntity + parseEntity on a real entity
// ============================================================================

describe('parseEntity (testnet entity)', () => {
  async function loadFixture() {
    mockGraphql({ GetEntity: () => testnetEntity })
    const raw = await fetchEntity(ENTITY_ID)
    if (!raw) throw new Error('fixture did not load')
    return raw
  }

  it('reads the entity fields', async () => {
    const raw = await loadFixture()

    expect(isEntity(raw)).toBe(true)
    const entity = parseEntity(raw)
    expect(entity.id).toBe(ENTITY_ID)
    expect(entity.version).toBe(1084995310)
    expect(entity.key).toEqual({
      id: '1000000070926',
      tenant: 'johannk-ws-ccp',
    })
    expect(entity.accessCapId).toBe(
      '0x7997908a376886909d250525b9c038be1a35cbbb1d1c689013d09ee1d21de219',
    )
    expect(entity.inFlight).toBe(false)
    expect(entity.metadata).toBeNull()
    expect(entity.identity).toBeNull()
  })

  it('lists every component with its kind', async () => {
    const entity = parseEntity(await loadFixture())

    expect(entity.components).toHaveLength(10)
    const kinds = entity.components.map((c) => c.kind).sort()
    expect(kinds).toEqual([
      'fuel::Fuel',
      'generator::Generator',
      'generic_module::GenericModule',
      'generic_module::GenericModule',
      'generic_module::GenericModule',
      'generic_module::GenericModule',
      'generic_module::GenericModule',
      'inventory::Inventory',
      'layout::Layout',
      'power_grid::PowerGrid',
    ])
    expect(entity.genericModules).toHaveLength(5)
    expect(entity.genericModules[0]?.typeId).toBe('97517')
  })

  it('parses the layout sections in layout order', async () => {
    const entity = parseEntity(await loadFixture())

    expect(entity.layout).toEqual({
      shellId: null,
      sections: [
        {
          id: '1000000070927',
          moduleIds: [
            '1000000070928',
            '1000000070929',
            '1000000070930',
            '1000000070931',
            '1000000070932',
            '1000000070960',
            '1000000070968',
          ],
        },
        { id: '1000000070964', moduleIds: ['1000000070965'] },
      ],
    })
  })

  it('parses the power grid', async () => {
    const { powerGrid } = parseEntity(await loadFixture())

    expect(powerGrid?.on).toBe(false)
    expect(powerGrid?.fuelCapacity).toBe('10000000')
    expect(powerGrid?.fuelImpulse).toBe('0')
    expect(powerGrid?.fuelContainmentBurden).toBe('0')
    expect(Object.keys(powerGrid?.modules ?? {})).toHaveLength(6)
    expect(powerGrid?.modules['1000000070932']).toEqual({
      desiredOnline: false,
      activeDraw: '0',
      powerReq: '12000',
      drawKind: 'Elastic',
      priority: '0',
      lineLoss: '0',
    })
    expect(
      Object.values(powerGrid?.modules ?? {}).map((m) => m.drawKind),
    ).toEqual(['Firm', 'Firm', 'Elastic', 'Firm', 'Firm', 'Firm'])
    expect(powerGrid?.generators).toEqual({
      '1000000070929': {
        online: false,
        maxOutputMw: '150000',
        containmentReduction: '100000',
        baseFuelRate: '10000',
      },
    })
    expect(powerGrid?.fuelSources).toEqual({ '1000000070931': '10000000' })
  })

  it('parses the empty inventory and action names', async () => {
    const entity = parseEntity(await loadFixture())

    expect(entity.inventories).toEqual([
      {
        componentId: '1000000070968',
        name: null,
        typeId: '98662',
        capacity: '100000',
        used: '0',
        items: [],
      },
    ])
    expect(entity.adminActions).toContain('deposit_fuel')
    expect(entity.adminActions).toHaveLength(8)
    expect(entity.ownerActions).toEqual([])
  })

  it('keeps each action with its requirements', async () => {
    const { actions, adminActions } = parseEntity(await loadFixture())

    expect(actions.map((action) => action.name)).toEqual(adminActions)
    expect(actions.every((action) => action.scope === 'admin')).toBe(true)
    expect(actions.find((action) => action.name === 'set_power_grid')).toEqual({
      name: 'set_power_grid',
      scope: 'admin',
      requirements: [
        {
          typeName:
            '652f9bbd18bf5b22ee20df4bdf2a750825b3157c0db085de139646ac3245cfcd::power_grid::OperateGrid',
          componentId: '13330415371254569694',
        },
      ],
    })
  })
})

describe('parseEntity (testnet entity with items)', () => {
  // Real GetEntity response for a test-tier (tetra) entity on testnet,
  // trimmed to its inventory component
  it('parses the item stacks with their volumes in nano-m³', async () => {
    mockGraphql({ GetEntity: () => testnetInventoryEntity })
    const raw = await fetchEntity(
      '0x6b1febbfb8f3318d1c9e394b36b1b64615156730ad1420e52ac238a45a4a3b89',
    )
    if (!raw) throw new Error('fixture did not load')

    const [inventory] = parseEntity(raw).inventories
    expect(inventory).toMatchObject({
      componentId: '1000000057609',
      typeId: '98662',
      capacity: '260100000000',
      used: '352834018',
    })
    expect(inventory?.items).toEqual([
      {
        typeId: '98214',
        variantId: '869',
        quantity: '80',
        decimals: 0,
        unitVolume: '1245073',
        volume: '99605840',
      },
      {
        typeId: '95340',
        variantId: '77',
        quantity: '2',
        decimals: 0,
        unitVolume: '10000000',
        volume: '20000000',
      },
      {
        typeId: '96715',
        variantId: '1192',
        quantity: '592000000000',
        decimals: 9,
        unitVolume: '311526',
        volume: '184423392',
      },
      {
        typeId: '98210',
        variantId: '656',
        quantity: '6',
        decimals: 0,
        unitVolume: '8134131',
        volume: '48804786',
      },
    ])
    // The stacks add up to the inventory's used volume, as on chain
    const total = (inventory?.items ?? []).reduce(
      (sum, item) => sum + BigInt(item.volume),
      0n,
    )
    expect(String(total)).toBe(inventory?.used)
  })
})

// ============================================================================
// parseEntity component parsers
// ============================================================================

describe('parseEntity', () => {
  function raw(fields: RawEntity['fields']): RawEntity {
    return {
      version: 3,
      contents: {
        type: { repr: `${PKG}::entity::Entity` },
        json: {
          id: '0xe',
          key: { id: '1', tenant: 't' },
          access_cap_id: '0xcap',
        },
      },
      fields,
    }
  }

  const component = (
    id: string,
    kind: string,
    inner: unknown,
    table: RawEntity['fields'][number]['table'] = null,
  ): RawEntity['fields'][number] => ({
    name: {
      type: { repr: `${PKG}::entity::ComponentKey` },
      json: { pos0: id },
    },
    value: {
      type: { repr: `${PKG}::component::Component<0xabc::${kind}>` },
      json: { version: '1', inner, name: 'label' },
    },
    table,
  })

  it('parses inventory items from LinkedTable nodes', () => {
    const entity = parseEntity(
      raw([
        component(
          '9',
          'inventory::Inventory',
          { type_id: '5', capacity: '100', used: '30' },
          [
            {
              name: {
                type: { repr: 'VariantKey' },
                json: { tenant: 't', type_id: '77', variant_id: '0' },
              },
              value: {
                type: { repr: 'LinkedTableNode' },
                json: {
                  prev: null,
                  next: null,
                  value: { quantity: '3', unit_volume: '10', decimals: 0 },
                },
              },
            },
          ],
        ),
      ]),
    )

    expect(entity.inventories[0]).toEqual({
      componentId: '9',
      name: 'label',
      typeId: '5',
      capacity: '100',
      used: '30',
      items: [
        {
          typeId: '77',
          variantId: '0',
          quantity: '3',
          decimals: 0,
          unitVolume: '10',
          volume: '30',
        },
      ],
    })
  })

  it('skips inventory entries without a readable balance', () => {
    const entity = parseEntity(
      raw([
        component(
          '9',
          'inventory::Inventory',
          { type_id: '5', capacity: '100', used: '30' },
          [
            {
              name: {
                type: { repr: 'VariantKey' },
                json: { tenant: 't', type_id: '76', variant_id: '0' },
              },
              value: null,
            } as never,
            // A balance without unit_volume, and a key that is not a VariantKey
            {
              name: {
                type: { repr: 'VariantKey' },
                json: { tenant: 't', type_id: '75', variant_id: '0' },
              },
              value: {
                type: { repr: 'LinkedTableNode' },
                json: { prev: null, next: null, value: { quantity: '3' } },
              },
            },
            {
              name: { type: { repr: 'u64' }, json: '74' } as never,
              value: {
                type: { repr: 'LinkedTableNode' },
                json: {
                  prev: null,
                  next: null,
                  value: { quantity: '3', unit_volume: '10', decimals: 0 },
                },
              },
            },
            {
              name: {
                type: { repr: 'VariantKey' },
                json: { tenant: 't', type_id: '77', variant_id: '0' },
              },
              value: {
                type: { repr: 'LinkedTableNode' },
                json: {
                  prev: null,
                  next: null,
                  value: { quantity: '3', unit_volume: '10', decimals: 0 },
                },
              },
            },
          ],
        ),
      ]),
    )

    expect(entity.inventories[0]?.items).toEqual([
      {
        typeId: '77',
        variantId: '0',
        quantity: '3',
        decimals: 0,
        unitVolume: '10',
        volume: '30',
      },
    ])
  })

  it('parses metadata and identity', () => {
    const entity = parseEntity(
      raw([
        component('1', 'metadata::Metadata', {
          name: 'Rider',
          description: 'd',
          url: 'u',
        }),
        component('2', 'identity::Identity', {
          tribe_id: 98000001,
          owner: '0xwallet',
        }),
      ]),
    )

    expect(entity.metadata).toEqual({
      name: 'Rider',
      description: 'd',
      url: 'u',
    })
    expect(entity.identity).toEqual({ tribeId: 98000001, owner: '0xwallet' })
  })

  it('treats an unknown draw kind as Firm instead of trusting the cast', () => {
    const entity = parseEntity(
      raw([
        component('5', 'power_grid::PowerGrid', {
          on: true,
          fuel_quantity_at_last_settled: '0',
          fuel_capacity: '0',
          fuel_impulse: '0',
          fuel_containment_burden: '0',
          capacity_mw: '0',
          last_settled_ms: '0',
          modules: {
            contents: [
              {
                key: '9',
                value: {
                  module_spec: {
                    power_req: '1000',
                    draw_kind: { '@variant': 'Surge' },
                    priority: '2',
                    line_loss: '10',
                  },
                  desired_online: true,
                  active_draw_at_last_settled: '0',
                },
              },
            ],
          },
          generators: { contents: [] },
          fuel_sources: { contents: [] },
        }),
      ]),
    )

    expect(entity.powerGrid?.modules['9']).toEqual({
      desiredOnline: true,
      activeDraw: '0',
      powerReq: '1000',
      drawKind: 'Firm',
      priority: '2',
      lineLoss: '10',
    })
  })

  // A dev-v1.1.19 grid as GraphQL returns it (MW and fuel at 10^9, bay capacity
  // a volume): one 15 MW Generator, one 1000 m³ bay holding 99.82 kg of fuel
  // type 7 (impulse 90, 1 m³/kg), a 1 MW Firm module on
  const poolsGridJson = {
    on_at_last_settled: true,
    last_settled_ms: '1795772883135',
    modules: {
      contents: [
        {
          key: '888800006',
          value: {
            module_spec: {
              power_req: '1000000000',
              draw_kind: { '@variant': 'Firm' },
              priority: '0',
              line_loss: '0',
            },
            desired_online: true,
            active_draw_at_last_settled: '1000000000',
          },
        },
      ],
    },
    generators: {
      contents: [
        {
          key: '11926373565223139997',
          value: {
            fuel_type: '7',
            selectable_fuel_types: [],
            max_output_mw: '15000000000',
            impulse_limit: '100000000000',
            volatility_limit: '1',
            online: true,
          },
        },
      ],
    },
    bays: {
      contents: [
        {
          key: '7186600916314612625',
          value: {
            capacity: '1000000000000',
            containment_rating: '0',
            online: true,
            fuel: {
              fuel_type: '7',
              quantity: '99819888888',
              impulse: '90000000000',
              containment_burden: '14000000000',
              volatility: '5000000000',
              thermal_inefficiency: '0',
              unit_volume: '1000000000',
            },
          },
        },
      ],
    },
    stashed: { contents: [] },
  }

  it('parses a dev-v1.1.19+ grid as the pools model', () => {
    const grid = parseEntity(
      raw([component('5', 'power_grid::PowerGrid', poolsGridJson)]),
    ).powerGrid

    expect(grid).toMatchObject({
      model: 'pools',
      on: true,
      fuelQuantity: '99819888888',
      fuelCapacity: '1000000000000',
      capacityMw: '15000000000',
      lastSettledMs: '1795772883135',
      fuelImpulse: '90000000000',
      fuelContainmentBurden: '14000000000',
      fuelSources: { '7186600916314612625': '1000000000000' },
    })
    expect(grid?.generators['11926373565223139997']).toEqual({
      online: true,
      maxOutputMw: '15000000000',
      containmentReduction: '0',
      baseFuelRate: '0',
      fuelType: '7',
      impulseLimit: '100000000000',
      volatilityLimit: '1',
    })
    expect(grid?.bays?.['7186600916314612625']?.fuel).toEqual({
      fuelType: '7',
      quantity: '99819888888',
      impulse: '90000000000',
      containmentBurden: '14000000000',
      volatility: '5000000000',
      unitVolume: '1000000000',
    })
  })

  it('summarizes a pools grid in MW and kg, as the game burns it', () => {
    const grid = parseEntity(
      raw([component('5', 'power_grid::PowerGrid', poolsGridJson)]),
    ).powerGrid
    if (!grid) throw new Error('no grid')
    const summary = gridSummary(grid, 1795772883135)

    // 1 of 15 MW, at 10^4
    expect(summary.outputMw).toBe(150_000n)
    expect(summary.drawMw).toBe(10_000n)
    // 99.82 of 1_000 kg, at 10^4
    expect(summary.fuelNow).toBe(998_198n)
    expect(summary.fuelCapacity).toBe(10_000_000n)
    expect(summary.fuelUnit).toBe('kg')
    // 1 MW at impulse 90: 40 kg an hour, so 99.82 kg lasts about 2 h 30 min
    expect(summary.fuelBurnPerHour).toBe(400_000n)
    // smallest ms with ceil(ms × 10^18 ÷ (90 × 10^9 × 1000)) ≥ 99_819_888_888
    expect(summary.msUntilEmpty).toBe(8_983_790)
  })

  it('reads a dense-fuel bay: capacity is a volume, MW are at 10^9', () => {
    // tetra 1000000043939: 15 MW at 10^9, a 0.625 m³ bay holding 474.76 kg at
    // 0.00125 m³/kg (so 500 kg fits), a 0.1 MW Firm module
    const json = structuredClone(poolsGridJson)
    const module = json.modules.contents[0]?.value
    const bay = json.bays.contents[0]?.value
    if (!module || !bay) throw new Error('no fixture')
    module.module_spec.power_req = '100000000'
    module.active_draw_at_last_settled = '100000000'
    bay.capacity = '625000000'
    bay.fuel.quantity = '474761638090'
    bay.fuel.unit_volume = '1250000'
    const grid = parseEntity(
      raw([component('5', 'power_grid::PowerGrid', json)]),
    ).powerGrid
    if (!grid) throw new Error('no grid')
    const summary = gridSummary(grid, Number(json.last_settled_ms))

    expect(summary.status).toBe('online')
    expect(summary.outputMw).toBe(150_000n)
    expect(summary.drawMw).toBe(1_000n)
    expect(summary.fuelNow).toBe(4_747_616n)
    expect(summary.fuelCapacity).toBe(5_000_000n)
    expect(summary.fuelFraction).toBeCloseTo(0.9495, 3)
  })

  it('parses the access list, or leaves it null when absent', () => {
    const entity = parseEntity(
      raw([
        component('4', 'access_list::AccessList', {
          controllers: { contents: ['0xc1', '0xc2'] },
        }),
      ]),
    )

    expect(entity.controllers).toEqual(['0xc1', '0xc2'])
    expect(parseEntity(raw([])).controllers).toBeNull()
  })

  it('reads the attached manifest from the policy, or leaves it null', () => {
    const policy = (manifest: unknown): RawEntity['fields'][number] => ({
      name: { type: { repr: `${PKG}::entity::PolicyKey` }, json: {} },
      value: {
        type: { repr: `${PKG}::policy::Policy` },
        json: { version: '1', open: false, manifest, rules: { contents: [] } },
      },
      table: null,
    })

    expect(parseEntity(raw([policy('0xman')])).manifestId).toBe('0xman')
    expect(parseEntity(raw([policy(null)])).manifestId).toBeNull()
    expect(parseEntity(raw([])).manifestId).toBeNull()
  })

  it('keeps unknown components and reads the in-flight flag', () => {
    const entity = parseEntity(
      raw([
        component('3', 'killmail::Killmail', { kill_timestamp: '1' }),
        {
          name: { type: { repr: `${PKG}::entity::InFlight` }, json: {} },
          value: { type: { repr: 'bool' }, json: true as never },
          table: null,
        },
      ]),
    )

    expect(entity.components).toEqual([
      expect.objectContaining({ id: '3', kind: 'killmail::Killmail' }),
    ])
    expect(entity.inFlight).toBe(true)
  })

  it('treats the in-flight key as the lock, whatever its value', () => {
    const entity = parseEntity(
      raw([
        {
          name: { type: { repr: `${PKG}::entity::InFlight` }, json: {} },
          value: { type: { repr: 'bool' }, json: false as never },
          table: null,
        },
      ]),
    )

    expect(entity.inFlight).toBe(true)
  })
})

// ============================================================================
// fetchEntity paging
// ============================================================================

describe('fetchEntity', () => {
  it('pages dynamic fields and nested tables', async () => {
    const layout = (sections: unknown) =>
      componentNode(
        '2',
        'layout::Layout',
        {
          section_ids: { contents: ['10', '11'] },
          sections: { id: '0xtable', size: '2' },
          shell: null,
        },
        { sections },
      )
    const section = (id: string) => ({
      name: { type: { repr: 'u64' }, json: id },
      value: {
        type: { repr: 'Section' },
        json: { module_ids: { contents: [id] } },
      },
    })

    const fetchMock = mockGraphql({
      GetEntity: ({ cursor }) =>
        cursor === null
          ? entityResponse(
              '0xe',
              [layout(tableRef([section('10')], 'tc1'))],
              'c1',
            )
          : entityResponse('0xe', [
              componentNode('3', 'fuel::Fuel', { dummy_field: false }),
            ]),
      GetTableEntries: ({ address, after }) => {
        expect(address).toBe('0xtable')
        expect(after).toBe('tc1')
        return { data: { address: { dynamicFields: page([section('11')]) } } }
      },
    })

    const raw = await fetchEntity('0xe')
    const entity = parseEntity(raw as RawEntity)

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(entity.components.map((c) => c.id)).toEqual(['2', '3'])
    expect(entity.layout?.sections).toEqual([
      { id: '10', moduleIds: ['10'] },
      { id: '11', moduleIds: ['11'] },
    ])
  })

  it('throws when a nested table has more pages but no table id', async () => {
    mockGraphql({
      GetEntity: () =>
        entityResponse('0xe', [
          componentNode(
            '2',
            'layout::Layout',
            { section_ids: { contents: [] }, shell: null },
            { sections: tableRef([], 'tc1') },
          ),
        ]),
    })

    await expect(fetchEntity('0xe')).rejects.toThrow('no table id')
  })

  it('returns null when there is no object', async () => {
    mockGraphql({ GetEntity: () => NO_OBJECT })

    expect(await fetchEntity('0xwallet')).toBeNull()
  })

  it('throws on GraphQL errors', async () => {
    mockGraphql({ GetEntity: () => ({ errors: [{ message: 'boom' }] }) })

    await expect(fetchEntity('0xe')).rejects.toThrow('boom')
  })
})

// ============================================================================
// fetchEntityOwner
// ============================================================================

describe('fetchEntityOwner', () => {
  const ownedBy = (address: string) => ({
    data: {
      object: {
        owner: { __typename: 'AddressOwner', address: { address } },
      },
    },
  })

  it('returns the wallet when the cap is held by an address', async () => {
    mockGraphql({
      GetObjectOwner: () => ownedBy('0xwallet'),
      GetEntity: () => NO_OBJECT,
    })

    expect(await fetchEntityOwner('0xcap')).toEqual({
      kind: 'wallet',
      holder: '0xwallet',
      walletAddress: '0xwallet',
      character: null,
    })
  })

  it('resolves the character when the cap is parked on one', async () => {
    mockGraphql({
      GetObjectOwner: () => ownedBy('0xchar'),
      GetEntity: ({ address }) =>
        entityResponse(address as string, [
          componentNode('1', 'identity::Identity', {
            tribe_id: '5',
            owner: '0xwallet',
          }),
          componentNode('2', 'metadata::Metadata', {
            name: 'Rider',
            description: '',
            url: '',
          }),
        ]),
    })

    const owner = await fetchEntityOwner('0xcap')

    expect(owner.kind).toBe('character')
    expect(owner.holder).toBe('0xchar')
    expect(owner.walletAddress).toBe('0xwallet')
    expect(owner.character?.id).toBe('0xchar')
    expect(owner.character?.metadata?.name).toBe('Rider')
  })

  it('reuses the previous owner when the holder is unchanged', async () => {
    const previous = {
      kind: 'wallet' as const,
      holder: '0xwallet',
      walletAddress: '0xwallet',
      character: null,
    }
    const fetchMock = mockGraphql({
      GetObjectOwner: () => ownedBy('0xwallet'),
    })

    expect(await fetchEntityOwner('0xcap', previous)).toBe(previous)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('resolves again when the cap moved to another holder', async () => {
    mockGraphql({
      GetObjectOwner: () => ownedBy('0xother'),
      GetEntity: () => NO_OBJECT,
    })

    const owner = await fetchEntityOwner('0xcap', {
      kind: 'wallet',
      holder: '0xwallet',
      walletAddress: '0xwallet',
      character: null,
    })

    expect(owner.holder).toBe('0xother')
    expect(owner.walletAddress).toBe('0xother')
  })

  it('returns no owner when the cap is not address-owned', async () => {
    mockGraphql({
      GetObjectOwner: () => ({
        data: { object: { owner: { __typename: 'Shared' } } },
      }),
    })

    expect(await fetchEntityOwner('0xcap')).toEqual({
      kind: 'none',
      holder: null,
      walletAddress: null,
      character: null,
    })
  })

  it('reports an ObjectOwner holder as an object without fetching it', async () => {
    const fetchMock = mockGraphql({
      GetObjectOwner: () => ({
        data: {
          object: {
            owner: {
              __typename: 'ObjectOwner',
              address: { address: '0xwrapper' },
            },
          },
        },
      }),
    })

    expect(await fetchEntityOwner('0xcap')).toEqual({
      kind: 'object',
      holder: '0xwrapper',
      walletAddress: null,
      character: null,
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('reports a non-entity object holder as an object', async () => {
    mockGraphql({
      GetObjectOwner: () => ownedBy('0xthing'),
      GetEntity: () => {
        const response = entityResponse('0xthing', [])
        response.data.object.asMoveObject.contents.type.repr = '0x2::foo::Foo'
        return response
      },
    })

    expect(await fetchEntityOwner('0xcap')).toEqual({
      kind: 'object',
      holder: '0xthing',
      walletAddress: null,
      character: null,
    })
  })

  it('resolves a character with no identity to no wallet', async () => {
    mockGraphql({
      GetObjectOwner: () => ownedBy('0xchar'),
      GetEntity: ({ address }) => entityResponse(address as string, []),
    })

    const owner = await fetchEntityOwner('0xcap')

    expect(owner.kind).toBe('character')
    expect(owner.walletAddress).toBeNull()
    expect(owner.character?.id).toBe('0xchar')
  })
})

// ============================================================================
// fetchManifest
// ============================================================================

describe('fetchManifest', () => {
  const manifestResponse = (type = `${PKG}::manifest::Manifest`) => ({
    data: {
      object: {
        address: '0xman',
        version: 1,
        digest: 'd',
        asMoveObject: {
          contents: {
            type: { repr: type },
            json: {
              name: 'Kestrel',
              characters: { id: '0xroster', size: '3' },
              roster_version: '2',
            },
          },
        },
      },
    },
  })
  const member = (id: string) => ({
    name: { type: { repr: '0x2::object::ID' }, json: id },
    value: { type: { repr: 'bool' }, json: true },
  })

  it('reads the name and pages in every character', async () => {
    const fetchMock = mockGraphql({
      GetObjectWithJson: () => manifestResponse(),
      GetTableEntries: ({ address, after }) => {
        expect(address).toBe('0xroster')
        return {
          data: {
            address: {
              dynamicFields:
                after === null
                  ? page([member('0xc1'), member('0xc2')], 'p1')
                  : page([member('0xc3')]),
            },
          },
        }
      },
    })

    expect(await fetchManifest('0xman')).toEqual({
      id: '0xman',
      name: 'Kestrel',
      characters: ['0xc1', '0xc2', '0xc3'],
      rosterVersion: 2,
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('returns null for an object that is not a manifest', async () => {
    mockGraphql({ GetObjectWithJson: () => manifestResponse('0x1::foo::Bar') })

    expect(await fetchManifest('0xman')).toBeNull()
  })

  it('throws on GraphQL errors', async () => {
    mockGraphql({
      GetObjectWithJson: () => ({ errors: [{ message: 'boom' }] }),
    })

    await expect(fetchManifest('0xman')).rejects.toThrow('boom')
  })
})

// ============================================================================
// fetchOwnedManifests
// ============================================================================

describe('fetchOwnedManifests', () => {
  const cap = (manifestId: string) => ({
    address: `0xcap-${manifestId}`,
    contents: { json: { manifest_id: manifestId } },
  })
  const capsPage = (nodes: unknown[], endCursor: string | null = null) => ({
    data: { address: { objects: page(nodes, endCursor) } },
  })
  const manifestObject = (id: string, name: string) => ({
    data: {
      object: {
        address: id,
        version: 1,
        digest: 'd',
        asMoveObject: {
          contents: {
            type: { repr: `${PKG}::manifest::Manifest` },
            json: {
              name,
              characters: { id: `${id}-roster`, size: '1' },
              roster_version: '0',
            },
          },
        },
      },
    },
  })
  const emptyRoster = { data: { address: { dynamicFields: page([]) } } }

  it('pages the wallet caps and reads each distinct manifest', async () => {
    const fetchMock = mockGraphql({
      GetOwnedObjectsWithJsonByType: ({ owner, object_type, after }) => {
        expect(owner).toBe('0xwallet')
        expect(object_type).toMatch(/::manifest::ManifestCap$/)
        return after === null || after === undefined
          ? capsPage([cap('0xm1'), cap('0xm2')], 'p1')
          : capsPage([cap('0xm2'), cap('0xm3')])
      },
      GetObjectWithJson: ({ address }) =>
        manifestObject(String(address), `name-${String(address)}`),
      GetTableEntries: () => emptyRoster,
    })

    const manifests = await fetchOwnedManifests('0xwallet', 'tauceti')

    expect(manifests.map((m) => m.id)).toEqual(['0xm1', '0xm2', '0xm3'])
    expect(manifests[0]?.name).toBe('name-0xm1')
    // 2 cap pages + 3 distinct manifests, each read and its roster paged
    expect(fetchMock).toHaveBeenCalledTimes(2 + 3 * 2)
  })

  it('skips a cap whose manifest no longer exists', async () => {
    mockGraphql({
      GetOwnedObjectsWithJsonByType: () =>
        capsPage([cap('0xgone'), cap('0xm1')]),
      GetObjectWithJson: ({ address }) =>
        address === '0xgone'
          ? { data: { object: null } }
          : manifestObject('0xm1', 'Kestrel'),
      GetTableEntries: () => emptyRoster,
    })

    const manifests = await fetchOwnedManifests('0xwallet', 'tauceti')

    expect(manifests.map((m) => m.id)).toEqual(['0xm1'])
  })

  it('returns nothing for a wallet without caps', async () => {
    mockGraphql({
      GetOwnedObjectsWithJsonByType: () => ({ data: { address: null } }),
    })

    expect(await fetchOwnedManifests('0xwallet', 'tauceti')).toEqual([])
  })

  it('throws on GraphQL errors', async () => {
    mockGraphql({
      GetOwnedObjectsWithJsonByType: () => ({ errors: [{ message: 'boom' }] }),
    })

    await expect(fetchOwnedManifests('0xwallet', 'tauceti')).rejects.toThrow(
      'boom',
    )
  })
})

// ============================================================================
// fetchManifestsListing
// ============================================================================

describe('fetchManifestsListing', () => {
  const MINE = `0x${'a'.repeat(64)}`
  const OTHER = `0x${'b'.repeat(64)}`
  const added = (manifestId: string, characters: string[], checkpoint = 1) => ({
    contents: { json: { manifest_id: manifestId, characters } },
    transaction: { effects: { checkpoint: { sequenceNumber: checkpoint } } },
  })

  afterEach(() => {
    resetManifestListingIndex()
  })
  const eventsPage = (nodes: unknown[], endCursor: string | null = null) => ({
    data: { events: page(nodes, endCursor) },
  })
  const manifestObject = (id: string) => ({
    data: {
      object: {
        address: id,
        version: 1,
        digest: 'd',
        asMoveObject: {
          contents: {
            type: { repr: `${PKG}::manifest::Manifest` },
            json: {
              name: `name-${id}`,
              characters: { id: `${id}-roster`, size: '1' },
              roster_version: '0',
            },
          },
        },
      },
    },
  })
  const roster = (members: Record<string, string[]>) => ({
    GetTableEntries: ({ address }: Record<string, unknown>) => ({
      data: {
        address: {
          dynamicFields: page(
            (members[String(address).replace('-roster', '')] ?? []).map(
              (id) => ({
                name: { type: { repr: '0x2::object::ID' }, json: id },
                value: { type: { repr: 'bool' }, json: true },
              }),
            ),
          ),
        },
      },
    }),
  })

  it('finds the manifests that listed the characters and still do', async () => {
    mockGraphql({
      GetEventsByTypeSince: ({ after }) =>
        after === null || after === undefined
          ? eventsPage([added('0xm1', [MINE]), added('0xm2', [OTHER])], 'p1')
          : eventsPage([added('0xm3', [OTHER, MINE]), added('0xm1', [MINE])]),
      GetObjectWithJson: ({ address }) => manifestObject(String(address)),
      ...roster({ '0xm1': [MINE], '0xm3': [OTHER, MINE] }),
    })

    const manifests = await fetchManifestsListing([MINE], 'tauceti')

    expect(manifests.map((m) => m.id)).toEqual(['0xm1', '0xm3'])
  })

  it('drops a manifest the character has since been removed from', async () => {
    mockGraphql({
      GetEventsByTypeSince: () => eventsPage([added('0xm1', [MINE])]),
      GetObjectWithJson: ({ address }) => manifestObject(String(address)),
      ...roster({ '0xm1': [OTHER] }),
    })

    expect(await fetchManifestsListing([MINE], 'tauceti')).toEqual([])
  })

  it('reads only the events since the last scan', async () => {
    const asked: unknown[] = []
    let events = [added('0xm1', [MINE], 10)]
    mockGraphql({
      GetEventsByTypeSince: (variables) => {
        asked.push(variables['after_checkpoint'])
        return eventsPage(events)
      },
      GetObjectWithJson: ({ address }) => manifestObject(String(address)),
      ...roster({ '0xm1': [MINE], '0xm2': [MINE] }),
    })

    expect(
      (await fetchManifestsListing([MINE], 'tauceti')).map((m) => m.id),
    ).toEqual(['0xm1'])
    events = [added('0xm1', [MINE], 10), added('0xm2', [MINE], 12)]
    expect(
      (await fetchManifestsListing([MINE], 'tauceti')).map((m) => m.id),
    ).toEqual(['0xm1', '0xm2'])
    // The first scan reads from the start; the next re-reads the last
    // checkpoint seen, in case it was cut short, and everything after
    expect(asked).toEqual([null, 9])
  })

  it('answers other characters from the events already scanned', async () => {
    const fetchMock = mockGraphql({
      GetEventsByTypeSince: () =>
        eventsPage([added('0xm1', [MINE], 4), added('0xm2', [OTHER], 4)]),
      GetObjectWithJson: ({ address }) => manifestObject(String(address)),
      ...roster({ '0xm1': [MINE], '0xm2': [OTHER] }),
    })

    await fetchManifestsListing([MINE], 'tauceti')
    const scans = () =>
      fetchMock.mock.calls.filter(([, init]) =>
        init.body.includes('GetEventsByTypeSince'),
      ).length
    expect(scans()).toBe(1)
    expect(
      (await fetchManifestsListing([OTHER], 'tauceti')).map((m) => m.id),
    ).toEqual(['0xm2'])
    // One page since checkpoint 3, not the whole history again
    expect(scans()).toBe(2)
  })

  it('shares one scan between concurrent calls', async () => {
    const fetchMock = mockGraphql({
      GetEventsByTypeSince: () => eventsPage([added('0xm1', [MINE])]),
      GetObjectWithJson: ({ address }) => manifestObject(String(address)),
      ...roster({ '0xm1': [MINE] }),
    })

    await Promise.all([
      fetchManifestsListing([MINE], 'tauceti'),
      fetchManifestsListing([MINE], 'tauceti'),
    ])
    expect(
      fetchMock.mock.calls.filter(([, init]) =>
        init.body.includes('GetEventsByTypeSince'),
      ),
    ).toHaveLength(1)
  })

  it('reads nothing without characters', async () => {
    const fetchMock = mockGraphql({})

    expect(await fetchManifestsListing([], 'tauceti')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws on GraphQL errors', async () => {
    mockGraphql({
      GetEventsByTypeSince: () => ({ errors: [{ message: 'boom' }] }),
    })

    await expect(fetchManifestsListing([MINE], 'tauceti')).rejects.toThrow(
      'boom',
    )
  })
})
