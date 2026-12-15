import type {
  GeneratorSnapshot,
  ModuleSnapshot,
  ProjectedPool,
  ProjectedSnapshot,
} from '@evefrontier/world-sdk'
import { describe, expect, it } from 'vitest'

import type { EntityPowerGrid } from '../../entity/types'
import { liveGrid, snapshotExpiresAt } from '../liveGrid'

/** Power and fuel on a `pools` grid are at 1e9; the console shows them at 1e4. */
const E9 = 1_000_000_000n
const E4 = 10_000n
const HYDROGEN = 1n

const pool = (overrides: Partial<ProjectedPool> = {}): ProjectedPool => ({
  poolFuelType: HYDROGEN,
  fuelType: HYDROGEN,
  quantity: 100n * E9,
  impulse: 90n * E9,
  containmentBurden: 0n,
  volatility: 1n * E9,
  thermalInefficiency: 0n,
  unitVolume: 0n,
  runOutMs: null,
  burnRate: 0n,
  ...overrides,
})

const powerModule = (
  overrides: Partial<ModuleSnapshot> = {},
): ModuleSnapshot => ({
  moduleId: 10n,
  powerReq: 20n * E9,
  drawKind: 'firm',
  priority: 0n,
  lineLoss: 0n,
  desiredOnline: true,
  drawMw: 20n * E9,
  status: 'online',
  ...overrides,
})

const generator = (
  overrides: Partial<GeneratorSnapshot> = {},
): GeneratorSnapshot => ({
  generatorId: 1n,
  fuelType: HYDROGEN,
  selectableFuelTypes: [HYDROGEN],
  maxOutputMw: 50n * E9,
  impulseLimit: 100n * E9,
  volatilityLimit: 1n * E9,
  online: true,
  status: 'online',
  outputMw: 50n * E9,
  ...overrides,
})

const snapshot = (
  overrides: Partial<ProjectedSnapshot> = {},
): ProjectedSnapshot => ({
  on: true,
  capacityMw: 50n * E9,
  usedMw: 20n * E9,
  pools: [pool({ burnRate: E9, runOutMs: 100_000n })],
  bays: [
    {
      fuelBayId: 2n,
      fuelType: HYDROGEN,
      quantity: 100n * E9,
      impulse: 90n * E9,
      containmentBurden: 0n,
      volatility: 1n * E9,
      thermalInefficiency: 0n,
      unitVolume: 0n,
      capacity: 0n,
      containmentRating: 0n,
      online: true,
    },
  ],
  modules: [powerModule()],
  generators: [generator()],
  stashed: [],
  ...overrides,
})

/** The grid as GraphQL last read it: stored on, full of fuel, as of time 0. */
const grid = (): EntityPowerGrid => ({
  model: 'pools',
  on: true,
  fuelQuantity: String(100n * E9),
  fuelCapacity: String(200n * E9),
  capacityMw: String(50n * E9),
  lastSettledMs: '0',
  fuelImpulse: String(90n * E9),
  fuelContainmentBurden: '0',
  modules: {
    '10': {
      desiredOnline: true,
      activeDraw: String(20n * E9),
      powerReq: String(20n * E9),
      drawKind: 'Firm',
      priority: '0',
      lineLoss: '0',
    },
  },
  generators: {
    '1': {
      online: true,
      maxOutputMw: String(50n * E9),
      containmentReduction: '0',
      baseFuelRate: '0',
      fuelType: String(HYDROGEN),
      impulseLimit: String(100n * E9),
      volatilityLimit: String(E9),
    },
  },
  fuelSources: { '2': '0' },
  bays: {
    '2': {
      capacity: '0',
      online: true,
      fuel: {
        fuelType: String(HYDROGEN),
        quantity: String(100n * E9),
        impulse: String(90n * E9),
        containmentBurden: '0',
        volatility: String(E9),
        unitVolume: '0',
      },
    },
  },
})

describe('liveGrid from a snapshot', () => {
  it('shows a grid stored as on, whose fuel has since run out, as tripped off', () => {
    const tripped = snapshot({
      on: false,
      capacityMw: 0n,
      usedMw: 0n,
      pools: [pool({ quantity: 0n, fuelType: null })],
      modules: [powerModule({ status: 'gridOff', drawMw: 0n })],
      generators: [generator({ status: 'gridOff', outputMw: 0n })],
    })
    const live = liveGrid(grid(), { snapshot: tripped, atMs: 0 }, 1_000)

    expect(live.on).toBe(false)
    expect(live.summary).toMatchObject({
      status: 'off',
      reason: 'mainOff',
      drawMw: 0n,
      fuelNow: 0n,
      fuelBurnPerHour: 0n,
      msUntilEmpty: null,
    })
    expect(live.modules['10']).toMatchObject({ status: 'mainOff', draw: 0n })
    expect(live.generators['1']).toMatchObject({
      status: 'mainOff',
      outputMw: 0n,
    })
  })

  it('shows a grid with no Firm load left on but dry as having no power', () => {
    const dry = snapshot({
      capacityMw: 0n,
      usedMw: 0n,
      pools: [pool({ quantity: 0n, fuelType: null })],
      modules: [
        powerModule({ drawKind: 'elastic', status: 'noFuel', drawMw: 0n }),
      ],
      generators: [generator({ status: 'noFuel', outputMw: 0n })],
    })
    const live = liveGrid(grid(), { snapshot: dry, atMs: 0 }, 0)

    expect(live.on).toBe(true)
    expect(live.summary).toMatchObject({
      status: 'noPower',
      reason: 'outOfFuel',
    })
    expect(live.modules['10']).toMatchObject({
      status: 'blocked',
      reason: 'outOfFuel',
    })
    expect(live.generators['1']?.status).toBe('stopped')
  })

  it('burns each pool down at its rate between reads', () => {
    const live = liveGrid(grid(), { snapshot: snapshot(), atMs: 0 }, 10_000)

    expect(live.summary).toMatchObject({
      status: 'online',
      outputMw: 50n * E4,
      drawMw: 20n * E4,
      headroomMw: 30n * E4,
      modulesOnline: 1,
      // 100 kg less 1 kg/s for 10 s
      fuelNow: 90n * E4,
      fuelFraction: 0.45,
      fuelBurnPerHour: 3_600n * E4,
      msUntilEmpty: 90_000,
      fuelUnit: 'kg',
      burnImpulse: 90n * E4,
    })
    expect(live.sources['2']).toEqual({
      perHour: 3_600n * E9,
      fuelNow: 90n * E9,
    })
    expect(live.generators['1']?.outputMw).toBe(50n * E4)
  })

  it('runs until the last run-out, which the chain stops at a trip', () => {
    // The small pool runs dry at 4.5 s and trips the grid, so the chain gives
    // the big one, burning too, no run-out
    const twoPools = snapshot({
      pools: [
        pool({ burnRate: E9, runOutMs: null }),
        pool({
          poolFuelType: 2n,
          fuelType: 2n,
          quantity: 45n * E9,
          burnRate: 10n * E9,
          runOutMs: 4_500n,
        }),
      ],
    })
    const live = liveGrid(grid(), { snapshot: twoPools, atMs: 0 }, 500)
    expect(live.summary.msUntilEmpty).toBe(4_000)
  })

  it('has no fuel left in a pool past its run-out', () => {
    const live = liveGrid(grid(), { snapshot: snapshot(), atMs: 0 }, 100_000)
    expect(live.summary.fuelNow).toBe(0n)
    expect(live.summary.msUntilEmpty).toBeNull()
  })

  it('shows an Elastic module drawing less than it asks for as reduced', () => {
    const live = liveGrid(
      grid(),
      {
        snapshot: snapshot({
          modules: [powerModule({ drawKind: 'elastic', drawMw: 5n * E9 })],
        }),
        atMs: 0,
      },
      0,
    )
    expect(live.modules['10']).toMatchObject({
      status: 'reduced',
      drawKind: 'Elastic',
      draw: 5n * E4,
    })
  })

  it('tells a Firm load that does not fit from generators making nothing', () => {
    const short = snapshot({
      usedMw: 0n,
      modules: [powerModule({ status: 'noPower', drawMw: 0n })],
    })
    expect(
      liveGrid(grid(), { snapshot: short, atMs: 0 }, 0).modules['10']?.reason,
    ).toBe('notEnoughPower')

    const idle = snapshot({
      capacityMw: 0n,
      usedMw: 0n,
      modules: short.modules,
    })
    expect(
      liveGrid(grid(), { snapshot: idle, atMs: 0 }, 0).modules['10']?.reason,
    ).toBe('generatorOff')
  })

  it('projects locally without a snapshot or on a fuelFactor grid', () => {
    const local = liveGrid(grid(), null, 0)
    expect(local.summary.status).toBe('online')

    const old = { ...grid(), model: 'fuelFactor' as const }
    const tripped = snapshot({ on: false })
    expect(liveGrid(old, { snapshot: tripped, atMs: 0 }, 0).on).toBe(true)
  })
})

describe('powerOn', () => {
  it('is null while the grid is on', () => {
    expect(
      liveGrid(grid(), { snapshot: snapshot(), atMs: 0 }, 0).powerOn,
    ).toBeNull()
  })

  it('reports the Firm load switched on and the generators output while off', () => {
    const off = snapshot({
      on: false,
      capacityMw: 0n,
      usedMw: 0n,
      modules: [powerModule({ status: 'gridOff', drawMw: 0n })],
      generators: [generator({ status: 'gridOff', outputMw: 10n * E9 })],
    })
    expect(liveGrid(grid(), { snapshot: off, atMs: 0 }, 0).powerOn).toEqual({
      trips: true,
      noOutput: false,
    })
  })

  it('decides on raw MW, below the 10^4 the console shows', () => {
    const off = (need: bigint, output: bigint) =>
      liveGrid(
        grid(),
        {
          snapshot: snapshot({
            on: false,
            usedMw: 0n,
            modules: [
              powerModule({ powerReq: need, status: 'gridOff', drawMw: 0n }),
            ],
            generators: [generator({ status: 'gridOff', outputMw: output })],
          }),
          atMs: 0,
        },
        0,
      ).powerOn
    // Equal at 10^4, yet the need is over by 1 raw unit: still trips
    expect(off(20n * E9 + 1n, 20n * E9)?.trips).toBe(true)
    // Output under 10^-4 MW reads as 0 on the console, but is not none
    expect(off(0n, 1n)).toEqual({ trips: false, noOutput: false })
  })

  it('leaves out Elastic and switched-off modules', () => {
    const off = snapshot({
      on: false,
      usedMw: 0n,
      modules: [
        powerModule({ moduleId: 10n, drawKind: 'elastic', drawMw: 0n }),
        powerModule({ moduleId: 11n, desiredOnline: false, drawMw: 0n }),
      ],
      generators: [generator({ outputMw: 0n })],
    })
    expect(liveGrid(grid(), { snapshot: off, atMs: 0 }, 0).powerOn).toEqual({
      trips: false,
      noOutput: true,
    })
  })

  it('projects locally on a pools grid, never on a fuelFactor one', () => {
    const short = grid()
    short.on = false
    const generator = short.generators['1']
    if (generator) generator.online = false
    expect(liveGrid(short, null, 0).powerOn).toEqual({
      trips: true,
      noOutput: true,
    })
    expect(
      liveGrid({ ...short, model: 'fuelFactor' }, null, 0).powerOn,
    ).toBeNull()
  })
})

describe('snapshotExpiresAt', () => {
  const pools = snapshot({
    pools: [
      pool({ runOutMs: 5_000n }),
      pool({ poolFuelType: 2n, runOutMs: 3_000n }),
      pool({ poolFuelType: 3n }),
    ],
  })

  it('is the earliest pool run-out, or null when none runs out', () => {
    expect(snapshotExpiresAt(pools, 0)).toBe(3_000)
    expect(snapshotExpiresAt(snapshot({ pools: [pool()] }), 0)).toBeNull()
  })

  it('skips run-outs already past', () => {
    expect(snapshotExpiresAt(pools, 3_000)).toBe(5_000)
    expect(snapshotExpiresAt(pools, 5_000)).toBeNull()
  })
})
