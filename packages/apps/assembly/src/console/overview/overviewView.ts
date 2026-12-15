import type { EntityPowerGrid, GridSummary } from '@evefrontier/dapp-kit'
import type {
  FuelData,
  OverviewSectionData,
  PowerReadouts,
  SectionModuleData,
} from '@eveworld/ui-components'

import { ago, fuelAmount, mw, timeLeft } from '../format'
import type { BoardSection } from './board'

/**
 * The props the ui-components views draw, built from the parsed entity.
 * Everything here is pure: the containers call the hooks and pass the
 * results in.
 */

/** Below this share of fuel, the fuel bar turns low. */
const LOW_FUEL = 0.1

export function gridReadouts(summary: GridSummary): PowerReadouts {
  return {
    outputMw: mw(summary.outputMw),
    drawMw: mw(summary.drawMw),
    headroomMw: mw(summary.headroomMw),
    hasOutput: summary.outputMw > 0n,
    gaugePercent:
      summary.outputMw > 0n
        ? Math.min(
            100,
            (Number(summary.drawMw) / Number(summary.outputMw)) * 100,
          )
        : 0,
  }
}

export function fuelPanel(
  grid: EntityPowerGrid,
  summary: GridSummary,
  nowMs: number,
): FuelData {
  const unit = summary.fuelUnit
  const burning = summary.fuelBurnPerHour > 0n && summary.drawMw > 0n
  return {
    fraction: summary.fuelFraction,
    low: summary.fuelFraction < LOW_FUEL,
    amount: fuelAmount(summary.fuelNow, unit),
    capacity: fuelAmount(summary.fuelCapacity, unit),
    unit,
    timeRemaining:
      burning && summary.msUntilEmpty !== null
        ? timeLeft(summary.msUntilEmpty)
        : '—',
    settledAgo: ago(nowMs - Number(grid.lastSettledMs)),
  }
}

/**
 * A module's value on the Overview: what it makes, what it draws, Offline, or
 * No breaker for a component that is not on the grid (not a power failure).
 */
function moduleValue(card: BoardSection['cards'][number]): {
  value: string
  tone?: SectionModuleData['tone']
} {
  if (card.lamp === null) return { value: 'No breaker' }
  if (card.makes > 0n) return { value: `+${mw(card.makes)} MW`, tone: 'gen' }
  if (card.lamp === 'on') return { value: `${mw(card.draw)} MW` }
  return { value: 'Offline', tone: 'off' }
}

/**
 * The Overview's section rows, with each module's display name from Datahub.
 * A section whose generators out-produce its draw shows the surplus as
 * `+n`; any other section shows what it draws on net. Components with no
 * breaker are counted in the total but are neither online nor offline.
 */
export function overviewSections(
  board: BoardSection[],
  names: Record<string, string>,
): OverviewSectionData[] {
  return board.map((section) => {
    const makes = section.cards.reduce((sum, card) => sum + card.makes, 0n)
    const withBreaker = section.cards.filter((card) => card.lamp !== null)
    const segments = withBreaker.map((card) => card.lamp === 'on')
    const online = segments.filter(Boolean).length
    const surplus = makes - section.drawMw
    return {
      id: section.id,
      name: section.name,
      total: section.cards.length,
      online,
      offline: withBreaker.length - online,
      // A section can draw more than its own generators make, the rest coming
      // from another section: that is a plain draw, not a negative surplus
      mw: surplus > 0n ? `+${mw(surplus)}` : mw(-surplus),
      ...(surplus > 0n && { mwTone: 'gen' as const }),
      segments,
      modules: section.cards.map((card) => ({
        id: card.componentId,
        name: (card.typeId && names[card.typeId]) || card.fallbackName,
        code: card.code,
        ...moduleValue(card),
      })),
    }
  })
}
