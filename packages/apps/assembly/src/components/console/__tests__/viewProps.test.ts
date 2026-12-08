import type {
  CharacterSummary,
  EntityData,
  EntityInventory,
  EntityOwner,
  EntityPowerGrid,
  GridSummary,
} from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'
import type { AirlockRow, BoardSection } from '../model'
import { toastData } from '../toastModel'
import {
  accessRows,
  airlockCards,
  candidates,
  consoleNote,
  fuelPanel,
  gridReadouts,
  identityViewProps,
  overviewSections,
  roleChip,
  shellLabel,
} from '../viewProps'

const entity = (metadata: EntityData['metadata']): EntityData =>
  ({ key: { id: '1000000070926', tenant: 'test' }, metadata }) as EntityData

const owner = (name: string, wallet = `0x${'a'.repeat(64)}`): EntityOwner =>
  ({
    walletAddress: wallet,
    character: { metadata: { name } },
  }) as unknown as EntityOwner

const summary = {
  status: 'online',
  modulesOnline: 2,
  modulesTotal: 3,
  drawMw: '20000',
  outputMw: '150000',
} as unknown as GridSummary

describe('shellLabel', () => {
  it("uses the shell's character name, else its wallet", () => {
    expect(shellLabel(owner('Oro'))).toBe('Oro')
    expect(shellLabel(owner(''))).toMatch(/^0xaaa\.\.\./)
    expect(shellLabel(null)).toBe('Unknown')
  })
})

describe('identityViewProps', () => {
  const withGrid = (
    metadata: EntityData['metadata'],
    extra: Partial<EntityData> = {},
  ): EntityData =>
    ({
      key: { id: '1000000070926', tenant: 'test' },
      metadata,
      layout: { shellId: null, sections: [{}, {}, {}] },
      powerGrid: { lastSettledMs: '0' },
      ...extra,
    }) as unknown as EntityData

  it('builds the id, name, status, dapp link and the two row groups', () => {
    const props = identityViewProps({
      entity: withGrid({
        name: 'Outpost Forge',
        description: 'Refining',
        url: 'example.com',
      }),
      owner: owner('Oro'),
      summary: fuelSummary({ drawMw: 30000n, outputMw: 150000n }),
      controllerCount: 3,
      nowMs: 14 * 60_000,
    })
    expect(props.assemblyId).toBe('1000000070926')
    expect(props.name).toBe('Outpost Forge')
    expect(props.description).toBe('Refining')
    expect(props.lamp).toEqual({ state: 'on', label: 'Online' })
    expect(props.dapp).toEqual({
      label: 'example.com',
      href: 'https://example.com/',
    })
    expect(props.groups).toEqual([
      [
        { label: 'Shell', value: 'Oro' },
        { label: 'Controllers', value: '3' },
      ],
      [
        { label: 'Fuel', value: '50%' },
        { label: 'Power grid', value: '3 / 15 MW' },
        { label: 'Sections', value: '3' },
        { label: 'Settled', value: '14 min ago' },
      ],
    ])
  })

  it('hides the controller count from visitors and handles no metadata or grid', () => {
    const props = identityViewProps({
      entity: entity(null),
      owner: null,
      summary: null,
      controllerCount: null,
      nowMs: 0,
    })
    expect(props.name).toBeNull()
    expect(props.description).toBeUndefined()
    expect(props.dapp).toBeUndefined()
    expect(props.lamp).toEqual({ state: 'off', label: 'No grid' })
    expect(props.groups).toEqual([[{ label: 'Shell', value: 'Unknown' }]])
  })
})

describe('toastData', () => {
  it('gives Done its short hash and link', () => {
    expect(
      toastData(
        {
          kind: 'done',
          title: 'Details saved',
          digest: '8Kx2UeQhWv5nB3pRqm4T',
        },
        (digest) => `tx/${digest}`,
      ),
    ).toEqual({
      kind: 'done',
      title: 'Details saved',
      digest: '8Kx2…qm4T',
      href: 'tx/8Kx2UeQhWv5nB3pRqm4T',
    })
  })

  it('passes Sending and Failed through', () => {
    const failed = { kind: 'failed', title: 'x', detail: 'y' } as const
    expect(toastData(failed, () => '')).toBe(failed)
  })
})

/** A pools grid: one 1_000 kg bay of fuel at impulse 90. */
const grid = (on = true): EntityPowerGrid =>
  ({
    model: 'pools',
    on,
    lastSettledMs: '0',
    fuelImpulse: '90000000000',
    fuelSources: {
      '0x00000000000000000000000000000000000000000000000000000000000abc12':
        '1000000000000',
    },
  }) as unknown as EntityPowerGrid

const fuelSummary = (overrides: Partial<GridSummary> = {}): GridSummary =>
  ({
    status: 'online',
    reason: null,
    outputMw: 150000n,
    drawMw: 30000n,
    headroomMw: 120000n,
    fuelFraction: 0.5,
    fuelNow: 5000000n,
    fuelSettled: 5000000n,
    fuelCapacity: 10000000n,
    msUntilEmpty: 2 * 3600000,
    // 40 kg/h at 3 MW
    fuelBurnPerHour: 400000n,
    fuelUnit: 'kg',
    burnImpulse: 900000n,
    ...overrides,
  }) as unknown as GridSummary

describe('gridReadouts', () => {
  it('formats the readouts and works out the gauge', () => {
    const readouts = gridReadouts(fuelSummary())
    expect(readouts.gaugePercent).toBe(20)
    expect(gridReadouts(fuelSummary({ outputMw: 0n })).gaugePercent).toBe(0)
  })

  it('reports output from the raw value, not the formatted text', () => {
    expect(gridReadouts(fuelSummary()).hasOutput).toBe(true)
    expect(gridReadouts(fuelSummary({ outputMw: 0n })).hasOutput).toBe(false)
    // Under 0.005 MW the text rounds to "0", but the grid still produces power
    const tiny = gridReadouts(fuelSummary({ outputMw: 4n, drawMw: 0n }))
    expect(tiny.outputMw).toBe('0')
    expect(tiny.hasOutput).toBe(true)
  })
})

describe('fuelPanel', () => {
  it('shows the amount, the time remaining and when it settled', () => {
    const fuel = fuelPanel(grid(), fuelSummary(), 60000)
    expect(fuel).toEqual({
      fraction: 0.5,
      low: false,
      amount: '500.00',
      capacity: '1,000.00',
      unit: 'kg',
      timeRemaining: '2 h 00 m',
      settledAgo: '1 min ago',
    })
  })

  it('has no time remaining while nothing burns, and flags low fuel', () => {
    const idle = fuelPanel(
      grid(false),
      fuelSummary({ fuelBurnPerHour: 0n, msUntilEmpty: null }),
      0,
    )
    expect(idle.timeRemaining).toBe('—')
    expect(fuelPanel(grid(), fuelSummary({ fuelFraction: 0.05 }), 0).low).toBe(
      true,
    )
  })
})

describe('overviewSections', () => {
  const card = (overrides: Record<string, unknown>) => ({
    componentId: 'c',
    code: '#c',
    typeId: null,
    fallbackName: 'Module',
    lamp: 'on',
    draw: 0n,
    makes: 0n,
    ...overrides,
  })

  const board = [
    {
      id: 's1',
      name: 'Section 1',
      code: '#1',
      drawMw: 10000n,
      cards: [
        card({
          componentId: 'g',
          code: '#g',
          kind: 'generator',
          fallbackName: 'Generator',
          makes: 150000n,
        }),
        card({
          componentId: 'a',
          code: '#a',
          typeId: '77',
          draw: 10000n,
        }),
        card({
          componentId: 'b',
          code: '#b',
          lamp: 'off',
          statusLabel: 'Off',
        }),
      ],
    },
    {
      id: 's2',
      name: 'Section 2',
      code: '#2',
      drawMw: 5000n,
      cards: [card({ componentId: 'd', draw: 5000n })],
    },
  ] as unknown as BoardSection[]

  it('counts online and offline modules and lights a segment for each online one', () => {
    const [first] = overviewSections(board, {})
    expect(first).toMatchObject({
      name: 'Section 1',
      total: 3,
      online: 2,
      offline: 1,
      segments: [true, true, false],
    })
  })

  it('shows what a section with a generator nets, and a plain section its draw', () => {
    const [first, second] = overviewSections(board, {})
    expect(first).toMatchObject({ mw: '+14', mwTone: 'gen' })
    expect(second).toMatchObject({ mw: '0.5' })
    expect(second?.mwTone).toBeUndefined()
  })

  it('shows a section that draws more than it makes as a plain draw, never a negative surplus', () => {
    const [short] = overviewSections(
      [
        {
          id: 's',
          name: 'Section 1',
          code: '#s',
          drawMw: 200000n,
          cards: [
            card({ componentId: 'g', makes: 150000n }),
            card({ componentId: 'a', draw: 200000n }),
          ],
        },
      ] as unknown as BoardSection[],
      {},
    )
    expect(short?.mw).toBe('5')
    expect(short?.mwTone).toBeUndefined()
  })

  it('does not report a component with no breaker as offline', () => {
    const [only] = overviewSections(
      [
        {
          id: 'nb',
          name: 'No breaker',
          code: '',
          drawMw: 0n,
          cards: [card({ componentId: 'h', lamp: null })],
        },
      ] as unknown as BoardSection[],
      {},
    )
    expect(only).toMatchObject({
      total: 1,
      online: 0,
      offline: 0,
      segments: [],
    })
    expect(only?.modules[0]).toMatchObject({ value: 'No breaker' })
    expect(only?.modules[0]?.tone).toBeUndefined()
  })

  it('names modules from Datahub, else the fallback, and values each by state', () => {
    const [first] = overviewSections(board, { '77': 'Refinery' })
    expect(first?.modules).toEqual([
      { id: 'g', name: 'Generator', code: '#g', value: '+15 MW', tone: 'gen' },
      { id: 'a', name: 'Refinery', code: '#a', value: '1 MW' },
      { id: 'b', name: 'Module', code: '#b', value: 'Offline', tone: 'off' },
    ])
  })
})

describe('airlockCards', () => {
  const airlocks = [
    {
      componentId: 'a1',
      code: '#a1',
      typeId: '88',
      sectionName: 'Section 1',
      inventory: {
        name: 'Storage',
        capacity: '1000',
        used: '250',
        items: [{ typeId: '99', quantity: '2', volume: '10' }],
      } as unknown as EntityInventory,
    },
  ] as AirlockRow[]

  it('shows how full each airlock is and what it holds', () => {
    const [card] = airlockCards(airlocks, { '99': 'Ore' })
    expect(card).toMatchObject({ name: 'Storage', fraction: 0.25 })
    expect(card?.items).toEqual([
      { id: '99', name: 'Ore', quantity: '2', volume: '0.2' },
    ])
  })

  it('names an item by its type id until its name loads', () => {
    const [card] = airlockCards(airlocks, {})
    expect(card?.items[0]?.name).toBe('Type 99')
  })
})

const id = (digit: string) => `0x${digit.repeat(64)}`

describe('accessRows', () => {
  const rows = [
    {
      key: 'c1',
      characterId: id('1'),
      name: 'Oro',
      address: id('a'),
      isShell: false,
    },
    {
      key: 'shell',
      characterId: id('2'),
      name: '',
      address: null,
      isShell: true,
    },
  ]

  it('gives the shell a Remove on every row but its own, with its label', () => {
    const removed: string[] = []
    const out = accessRows(rows, {
      viewerId: id('9'),
      role: 'shell',
      onRemove: (_, label) => removed.push(label),
    })
    out[0]?.onRemove?.()
    expect(removed).toEqual(['Oro'])
    expect(out[1]?.onRemove).toBeUndefined()
    expect(out[1]?.name).toBe('Unknown character')
  })

  it('gives a controller no Remove: the list is read-only', () => {
    const out = accessRows(rows, {
      viewerId: id('1'),
      role: 'controller',
      onRemove: () => {},
    })
    expect(out.map((row) => row.onRemove)).toEqual([undefined, undefined])
  })

  it('marks You on the viewer, or on the shell row for the shell', () => {
    const asController = accessRows(rows, {
      viewerId: id('1'),
      role: 'controller',
      onRemove: () => {},
    })
    expect(asController.map((row) => row.isYou)).toEqual([true, false])
    const asShell = accessRows(rows, {
      viewerId: null,
      role: 'shell',
      onRemove: () => {},
    })
    expect(asShell.map((row) => row.isYou)).toEqual([false, true])
  })
})

describe('candidates', () => {
  const character = (digit: string, name: string): CharacterSummary =>
    ({
      characterId: id(digit),
      keyId: `21120001${digit}`,
      name,
      walletAddress: id('f'),
    }) as CharacterSummary

  it("shows the character's in-game id, not the object id", () => {
    const out = candidates([character('1', 'Oro')], {
      controllers: [],
      shellId: null,
      onPick: () => {},
    })
    expect(out[0]?.code).toBe('#211200011')
  })

  it('falls back to the end of the object id when the event had no key', () => {
    const out = candidates([{ ...character('1', 'Oro'), keyId: '' }], {
      controllers: [],
      shellId: null,
      onPick: () => {},
    })
    expect(out[0]?.code).toBe(`#${id('1').slice(-6)}`)
  })

  it('tags the shell and existing controllers', () => {
    const out = candidates(
      [character('1', 'Oro'), character('2', ''), character('3', 'Vex')],
      { controllers: [id('2')], shellId: id('1'), onPick: () => {} },
    )
    expect(out.map((candidate) => candidate.tag)).toEqual([
      'Shell',
      'Controller',
      undefined,
    ])
    expect(out[1]?.name).toBe('Unnamed character')
  })
})

describe('roleChip', () => {
  it('says when access could not be checked, instead of loading for ever', () => {
    expect(
      roleChip({
        role: 'visitor',
        preview: false,
        failed: true,
        connected: true,
      }),
    ).toEqual({ role: 'visitor', label: "Couldn't check access" })
    // A preview shows the forced role regardless
    expect(
      roleChip({ role: 'shell', preview: true, failed: true, connected: true })
        ?.label,
    ).toBe('shell · preview')
  })

  it('labels the role, a visitor and a preview', () => {
    expect(
      roleChip({ role: 'shell', preview: false, connected: true }),
    ).toEqual({
      role: 'shell',
      label: 'shell',
    })
    expect(
      roleChip({ role: 'visitor', preview: false, connected: true })?.label,
    ).toBe('Visitor · read only')
    expect(
      roleChip({ role: 'controller', preview: true, connected: false })?.label,
    ).toBe('controller · preview')
    expect(
      roleChip({ role: 'visitor', preview: false, connected: false }),
    ).toBeNull()
  })
})

describe('roleChip while loading', () => {
  it('stays neutral while the role loads, unless a preview is forced', () => {
    expect(
      roleChip({
        role: 'visitor',
        preview: false,
        loading: true,
        connected: true,
      }),
    ).toEqual({ role: '', label: 'Checking access…' })
    expect(
      roleChip({ role: 'shell', preview: true, loading: true, connected: true })
        ?.label,
    ).toBe('shell · preview')
  })
})

describe('consoleNote', () => {
  it('says why there is nothing to show', () => {
    expect(consoleNote({ loading: true, error: null })).toBe(
      'Reading the Assembly…',
    )
    expect(consoleNote({ loading: false, error: 'boom' })).toBe(
      'Could not read the Assembly: boom',
    )
    expect(consoleNote({ loading: false, error: null })).toMatch(/^No Assembly/)
  })
})
