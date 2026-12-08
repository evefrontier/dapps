import {
  abbreviateAddress,
  type CharacterSummary,
  type EntityData,
  type EntityOwner,
  type EntityPowerGrid,
  type EntityRole,
  type GridSummary,
  isController,
  sameAddress,
} from '@evefrontier/dapp-kit'
import type {
  AirlockData,
  CandidateData,
  ControllerRowData,
  FuelData,
  IdentityRow,
  LampState,
  OverviewSectionData,
  PowerReadouts,
  SectionModuleData,
} from '@eveworld/ui-components'

import { httpsUrl } from './dappSource'
import {
  ago,
  characterCode,
  count,
  fuelAmount,
  hostOf,
  m3,
  mw,
  timeLeft,
} from './format'
import { type AirlockRow, type BoardSection, gridLamp } from './model'
import type { ControllerRow } from './useControllerRows'

/**
 * The props the ui-components views draw, built from the parsed entity.
 * Everything here is pure: the containers call the hooks and pass the
 * results in.
 */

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

/**
 * The Controllers list as the Access tab draws it. When the viewer is the
 * shell, every removable row but the shell's gets Remove, which calls `onRemove` with
 * its character id and label; for anyone else the list is read-only. "You"
 * marks the viewer's character, or the shell row when the viewer is the
 * shell.
 */
export function accessRows(
  rows: ControllerRow[],
  {
    viewerId,
    role,
    onRemove,
    canRemove = () => true,
  }: {
    viewerId: string | null
    role: EntityRole
    onRemove: (characterId: string, label: string) => void
    /** Whether a row's character can be removed; defaults to every row */
    canRemove?: (characterId: string) => boolean
  },
): ControllerRowData[] {
  return rows.map((row) => {
    const label = row.name || 'Unknown character'
    const { characterId } = row
    return {
      key: row.key,
      name: label,
      isShell: row.isShell,
      isYou:
        sameAddress(row.characterId, viewerId) ||
        (row.isShell && role === 'shell'),
      address: abbreviateAddress(row.address ?? ''),
      ...(row.address && { addressTitle: row.address }),
      ...(role === 'shell' &&
        !row.isShell &&
        characterId &&
        canRemove(characterId) && {
          onRemove: () => onRemove(characterId, label),
        }),
    }
  })
}

/**
 * Character lookup results (by name, or by wallet), tagged when already the
 * shell or a controller. Each shows the character's in-game id (`key.id`).
 */
export function candidates(
  results: CharacterSummary[],
  {
    controllers,
    shellId,
    onPick,
  }: {
    controllers: string[] | null | undefined
    shellId: string | null
    onPick: (character: CharacterSummary) => void
  },
): CandidateData[] {
  return results.map((character) => {
    const tag = sameAddress(character.characterId, shellId)
      ? ('Shell' as const)
      : isController(character.characterId, controllers)
        ? ('Controller' as const)
        : undefined
    return {
      id: character.characterId,
      name: character.name || 'Unnamed character',
      code: characterCode(character),
      wallet: abbreviateAddress(character.walletAddress),
      ...(tag && { tag }),
      onPick: () => onPick(character),
    }
  })
}

/**
 * The top bar's role chip, or null for a visitor with no wallet. A forced
 * view (`assembly-view-as`) is always labelled, wallet or not. While the
 * role is still loading it reads "Checking access…" with no role styling,
 * rather than Visitor.
 */
export function roleChip({
  role,
  preview,
  loading = false,
  failed = false,
  connected,
}: {
  role: EntityRole
  preview: boolean
  loading?: boolean
  /** The access check failed, so the role may be lower than it is */
  failed?: boolean
  connected: boolean
}): { role: string; label: string } | null {
  if (!connected && !preview) return null
  if (loading && !preview) return { role: '', label: 'Checking access…' }
  if (failed && !preview) return { role, label: "Couldn't check access" }
  const label = preview
    ? `${role} · preview`
    : role === 'visitor'
      ? 'Visitor · read only'
      : role
  return { role, label }
}

/** What the console says before it has an Assembly to show. */
export function consoleNote({
  loading,
  error,
}: {
  loading: boolean
  error: string | null | undefined
}): string {
  if (loading) return 'Reading the Assembly…'
  if (error) return `Could not read the Assembly: ${error}`
  return 'No Assembly selected. Open this from an Assembly in the game.'
}
