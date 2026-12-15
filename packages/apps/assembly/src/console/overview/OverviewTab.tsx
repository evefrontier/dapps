import type { LiveGrid } from '@evefrontier/dapp-kit'
import { type EntityData, useTypeNames } from '@evefrontier/dapp-kit'
import { OverviewView } from '@eveworld/ui-components'
import { useMemo } from 'react'
import { buildBoard } from './board'
import MainBreaker from './MainBreaker'
import { fuelPanel, gridReadouts, overviewSections } from './overviewView'

/**
 * Is it running, and what is on? Power and fuel, the main breaker's switch,
 * and every section's modules, one section open at a time. The shell and
 * controllers switch the main breaker; the rest is read-only for every role.
 */
const OverviewTab = ({
  entity,
  live,
  nowMs,
  writable,
}: {
  entity: EntityData
  /** The grid now; null when there is no grid */
  live: LiveGrid | null
  nowMs: number
  /** Shell or controller: the main breaker has a switch */
  writable: boolean
}) => {
  const board = useMemo(() => buildBoard(entity, live), [entity, live])
  const typeIds = useMemo(
    () =>
      board.flatMap((section) =>
        section.cards.flatMap((card) => (card.typeId ? [card.typeId] : [])),
      ),
    [board],
  )
  const names = useTypeNames(typeIds)
  const grid = entity.powerGrid

  return (
    <OverviewView
      grid={
        grid && live
          ? {
              readouts: gridReadouts(live.summary),
              fuel: fuelPanel(grid, live.summary, nowMs),
            }
          : null
      }
      sections={overviewSections(board, names)}
      action={
        grid && (
          <MainBreaker
            entity={entity}
            on={live?.on ?? grid.on}
            writable={writable}
            powerOn={live?.powerOn ?? null}
          />
        )
      }
    />
  )
}

export default OverviewTab
