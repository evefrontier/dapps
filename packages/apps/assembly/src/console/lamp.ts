import type { GridStatus, GridSummary } from '@evefrontier/dapp-kit'

/** Lamp colour: on (brand), wait (amber), main (red ring), off (hollow). */
export type Lamp = 'on' | 'wait' | 'main' | 'off'

const GRID_STATUS: Record<GridStatus, { lamp: Lamp; label: string }> = {
  online: { lamp: 'on', label: 'Online' },
  off: { lamp: 'main', label: 'Power off' },
  noPower: { lamp: 'wait', label: 'No power' },
}

/** The big state lamp in the identity panel. */
export function gridLamp(summary: GridSummary | null): {
  lamp: Lamp
  label: string
} {
  if (!summary) return { lamp: 'off', label: 'No grid' }
  return GRID_STATUS[summary.status]
}
