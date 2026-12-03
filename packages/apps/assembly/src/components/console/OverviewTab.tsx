import {
  type EntityData,
  type GridSummary,
  useTypeNames,
} from '@evefrontier/dapp-kit'
import { OverviewView } from '@eveworld/ui-components'
import { useMemo } from 'react'

import MainBreaker from './MainBreaker'
import { buildBoard } from './model'
import { fuelPanel, gridReadouts, overviewSections } from './viewProps'

/**
 * Is it running, and what is on? Power and fuel, the main breaker's switch,
 * and every section's modules, one section open at a time. The shell and
 * controllers switch the main breaker; the rest is read-only for every role.
 */
const OverviewTab = ({
  entity,
  summary,
  nowMs,
  writable,
}: {
  entity: EntityData
  summary: GridSummary | null
  nowMs: number
  /** Shell or controller: the main breaker has a switch */
  writable: boolean
}) => {
  const board = useMemo(() => buildBoard(entity, nowMs), [entity, nowMs])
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
        grid && summary
          ? {
              readouts: gridReadouts(summary),
              fuel: fuelPanel(grid, summary, nowMs),
            }
          : null
      }
      sections={overviewSections(board, names)}
      action={
        grid && <MainBreaker entity={entity} on={grid.on} writable={writable} />
      }
    />
  )
}

export default OverviewTab
