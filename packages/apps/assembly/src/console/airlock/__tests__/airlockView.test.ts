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
      // Stacks from a real testnet inventory; volumes are nano-m³
      inventory: {
        name: 'Storage',
        capacity: '1000000000',
        used: '250000000',
        items: [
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
        ],
      } as unknown as EntityInventory,
    },
  ] as AirlockRow[]

  it('shows how full each airlock is and what it holds', () => {
    const [card] = airlockCards(airlocks, { '95340': 'Ore' })
    expect(card).toMatchObject({
      name: 'Storage',
      used: '0.25',
      capacity: '1',
      fraction: 0.25,
    })
    expect(card?.items).toEqual([
      { id: '95340:77', name: 'Ore', quantity: '2', volume: '0.02' },
      {
        id: '96715:1192',
        name: 'Type 96715',
        quantity: '592 kg',
        volume: '0.18',
      },
    ])
  })

  it('names an item by its type id until its name loads', () => {
    const [card] = airlockCards(airlocks, {})
    expect(card?.items[0]?.name).toBe('Type 95340')
  })
})
