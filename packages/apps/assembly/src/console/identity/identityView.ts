import {
  abbreviateAddress,
  type EntityData,
  type EntityOwner,
  type GridSummary,
} from '@evefrontier/dapp-kit'
import type { IdentityRow, LampState } from '@eveworld/ui-components'

import { httpsUrl } from '../dapp/dappSource'
import { ago, hostOf, mw } from '../format'
import { gridLamp } from '../lamp'

/** The shell's character name, or its wallet when the character has none. */
export const shellLabel = (owner: EntityOwner | null): string =>
  owner?.character?.metadata?.name ||
  abbreviateAddress(owner?.walletAddress ?? owner?.holder ?? '') ||
  'Unknown'

/**
 * The status sidebar: the grid's state, the Assembly's id, name, description
 * and dapp link, then the key-value rows in two groups: who runs it, and how
 * it is doing (fuel, power, sections, last settled).
 */
export function identityViewProps({
  entity,
  owner,
  summary,
  controllerCount,
  nowMs,
}: {
  entity: EntityData
  owner: EntityOwner | null
  summary: GridSummary | null
  /**
   * Null hides the row: the count is unknown until the shell is.
   */
  controllerCount: number | null
  nowMs: number
}): {
  assemblyId: string
  name: string | null
  lamp: { state: LampState; label: string }
  description?: string
  dapp?: { label: string; href: string }
  groups: IdentityRow[][]
} {
  const metadata = entity.metadata
  const state = gridLamp(summary)
  const url = metadata?.url?.trim()
  const dappUrl = url ? httpsUrl(url)?.href : undefined
  const grid = entity.powerGrid

  const who: IdentityRow[] = [{ label: 'Shell', value: shellLabel(owner) }]
  if (controllerCount !== null) {
    who.push({ label: 'Controllers', value: String(controllerCount) })
  }

  const health: IdentityRow[] = []
  if (summary) {
    health.push(
      { label: 'Fuel', value: `${Math.round(summary.fuelFraction * 100)}%` },
      {
        label: 'Power grid',
        value: `${mw(summary.drawMw)} / ${mw(summary.outputMw)} MW`,
      },
    )
  }
  if (entity.layout) {
    health.push({
      label: 'Sections',
      value: String(entity.layout.sections.length),
    })
  }
  if (grid) {
    health.push({
      label: 'Settled',
      value: ago(nowMs - Number(grid.lastSettledMs)),
    })
  }

  return {
    assemblyId: entity.key.id,
    name: metadata?.name || null,
    lamp: { state: state.lamp, label: state.label },
    ...(metadata?.description && { description: metadata.description }),
    ...(dappUrl && { dapp: { label: hostOf(dappUrl), href: dappUrl } }),
    groups: health.length ? [who, health] : [who],
  }
}
