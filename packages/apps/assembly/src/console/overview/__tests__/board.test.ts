import type { EntityData } from '@evefrontier/dapp-kit'
import { liveGrid } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'
import { entity } from '../../__tests__/fixtures'
import { buildBoard } from '../board'

/** The board with the grid projected locally at time 0 */
const boardOf = (e: EntityData) =>
  buildBoard(e, e.powerGrid ? liveGrid(e.powerGrid, null, 0) : null)

const cardsOf = (board: ReturnType<typeof buildBoard>) =>
  Object.fromEntries(
    board.flatMap((s) => s.cards.map((c) => [c.componentId.slice(-3), c])),
  )

describe('buildBoard', () => {
  it('lays out sections in order, then unplaced grid parts, then parts with no breaker', () => {
    const board = boardOf(entity())
    expect(board.map((s) => [s.name, s.cards.map((c) => c.code)])).toEqual([
      ['Section 1', ['#000001', '#000002', '#000010']],
      ['Section 2', ['#000011', '#000012']],
      ['Not in a section', ['#000099']],
      ['No breaker', ['#000050']],
    ])
  })

  it('sums each section’s live draw', () => {
    const board = boardOf(entity())
    expect(board[0]!.drawMw).toBe(1000n)
    expect(board[1]!.drawMw).toBe(50000n)
  })

  it('lights a fuel source by whether it is feeding, empty or idle', () => {
    const off = entity()
    off.powerGrid = { ...off.powerGrid!, on: false }
    expect(cardsOf(boardOf(off))['002']).toMatchObject({ lamp: 'off' })
    const dry = entity()
    dry.powerGrid = { ...dry.powerGrid!, fuelQuantity: '0' }
    expect(cardsOf(boardOf(dry))['002']).toMatchObject({ lamp: 'wait' })
    expect(cardsOf(boardOf(entity()))['002']).toMatchObject({
      lamp: 'on',
    })
  })

  it('works out each card’s lamp, draw and output', () => {
    const cards = cardsOf(boardOf(entity()))
    expect(cards['001']).toMatchObject({
      fallbackName: 'Generator',
      lamp: 'on',
      makes: 150000n,
    })
    expect(cards['002']).toMatchObject({
      // The bay is named by kind; its code is the component id, not a fuel type
      fallbackName: 'Fuel bay',
      code: '#000002',
    })
    expect(cards['010']).toMatchObject({
      typeId: '95315',
      lamp: 'on',
      draw: 1000n,
    })
    // Reduced still counts as on, with the draw it gets
    expect(cards['011']).toMatchObject({ lamp: 'on', draw: 50000n })
    expect(cards['012']).toMatchObject({ lamp: 'off', typeId: '98662' })
    expect(cards['050']).toMatchObject({
      lamp: null,
      fallbackName: 'shell::Hatch',
    })
  })

  it('puts everything on the main-off lamp when the grid is off', () => {
    const e = entity()
    e.powerGrid!.on = false
    const cards = cardsOf(boardOf(e))
    expect(cards['010']).toMatchObject({ lamp: 'main' })
    expect(cards['001']).toMatchObject({ lamp: 'main', makes: 0n })
  })

  it('leaves the grid component out: it is the main breaker, not a part with no breaker', () => {
    const e = entity()
    e.components = [
      ...e.components,
      {
        id: '1000000000060',
        name: null,
        kind: 'power_grid::PowerGrid',
        type: '0x1::component::Component<0x1::power_grid::PowerGrid>',
        json: {},
      },
    ]
    e.layout!.sections[1]!.moduleIds.push('1000000000060')
    const board = boardOf(e)
    const last = board[board.length - 1]!
    expect(last.name).toBe('No breaker')
    expect(last.cards.map((c) => c.code)).toEqual(['#000050'])
    expect(cardsOf(board)['060']).toBeUndefined()
  })

  it('names the only column Modules when there is no layout', () => {
    const board = boardOf(entity({ layout: null }))
    expect(board.map((s) => s.name)).toEqual(['Modules'])
  })
})
