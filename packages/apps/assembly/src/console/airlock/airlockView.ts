import type { AirlockData } from '@eveworld/ui-components'

import { m3, stackQuantity } from '../format'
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
          // Variants of one type are separate stacks
          id: `${item.typeId}:${item.variantId}`,
          name: names[item.typeId] || `Type ${item.typeId}`,
          quantity: stackQuantity(item.quantity, item.decimals),
          volume: m3(item.volume),
        })),
      }
    },
  )
}
