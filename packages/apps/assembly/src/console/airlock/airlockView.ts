import type { AirlockData } from '@eveworld/ui-components'

import { count, m3 } from '../format'
import type { AirlockRow } from './airlocks'

/**
 * The airlock cards: how full each is and what it holds. The same for every
 * role: an inventory is one shared balance per item on chain, not split by
 * owner, and it is public.
 */
export function airlockCards(
  airlocks: AirlockRow[],
  names: Record<string, string>,
): AirlockData[] {
  return airlocks.map(
    ({ componentId, code, typeId, sectionName, inventory }) => {
      const capacity = Number(inventory.capacity)
      return {
        id: componentId,
        name: names[typeId] || inventory.name || 'Airlock',
        code,
        sectionName,
        used: m3(inventory.used),
        capacity: m3(inventory.capacity),
        fraction: capacity > 0 ? Number(inventory.used) / capacity : 0,
        items: inventory.items.map((item) => ({
          id: item.typeId,
          name: names[item.typeId] || `Type ${item.typeId}`,
          quantity: count(item.quantity),
          volume: m3(BigInt(item.quantity) * BigInt(item.volume)),
        })),
      }
    },
  )
}
