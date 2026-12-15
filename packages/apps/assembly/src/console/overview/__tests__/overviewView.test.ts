import type { EntityPowerGrid, GridSummary } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'

import { fuelSummary } from '../../__tests__/fixtures'
import type { BoardSection } from '../board'
import { fuelPanel, gridReadouts, overviewSections } from '../overviewView'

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
