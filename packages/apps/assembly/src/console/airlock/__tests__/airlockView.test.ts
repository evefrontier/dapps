import type { EntityInventory } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'

import type { AirlockRow } from '../airlocks'
import { airlockCards } from '../airlockView'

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
