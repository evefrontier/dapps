import type {
  EntityData,
  EntityInventory,
  GridStatus,
  GridSummary,
  ModuleStatus,
} from '@evefrontier/dapp-kit'
import type { ConsoleTab } from '@eveworld/ui-components'
import { shortCode } from './format'
import type { LiveGrid } from './liveGrid'

/**
 * What the console draws, worked out from the parsed entity. Display names
 * of modules and airlocks come from Datahub by `typeId`, in the components;
 * `fallbackName` is used until (or unless) one loads.
 */

/** Lamp colour: on (brand), wait (amber), main (red ring), off (hollow). */
type Lamp = 'on' | 'wait' | 'main' | 'off'

interface BoardCard {
  componentId: string
  code: string
  typeId: string | null
  fallbackName: string
  /** Null for a component with no breaker (not on the grid) */
  lamp: Lamp | null
  /** Live draw, fixed point; 0 for anything that does not draw */
  draw: bigint
  /** Output while running, fixed point; 0 for anything but a running generator */
  makes: bigint
}

export interface BoardSection {
  id: string
  name: string
  code: string
  cards: BoardCard[]
  /** Sum of the live draw of its cards, fixed point */
  drawMw: bigint
}

export interface AirlockRow {
  componentId: string
  code: string
  typeId: string
  sectionName: string | null
  inventory: EntityInventory
}

const MODULE_LAMP: Record<ModuleStatus, Lamp> = {
  online: 'on',
  reduced: 'on',
  off: 'off',
  mainOff: 'main',
  blocked: 'wait',
}

const GENERATOR_LAMP: Record<'running' | 'mainOff' | 'stopped' | 'off', Lamp> =
  {
    running: 'on',
    mainOff: 'main',
    stopped: 'wait',
    off: 'off',
  }

const GRID_STATUS: Record<GridStatus, { lamp: Lamp; label: string }> = {
  online: { lamp: 'on', label: 'Online' },
  off: { lamp: 'main', label: 'Power off' },
  noPower: { lamp: 'wait', label: 'No power' },
}

const GRID_COMPONENT_KIND = 'power_grid::PowerGrid'

/** `Section 1`, `Section 2`… by position in the layout. */
const sectionName = (index: number): string => `Section ${index + 1}`

const sumDraw = (cards: BoardCard[]): bigint =>
  cards.reduce((sum, card) => sum + card.draw, 0n)

/** The section each component is in, by component id. */
function sectionNames(entity: EntityData): Map<string, string> {
  const names = new Map<string, string>()
  entity.layout?.sections.forEach((section, i) => {
    for (const id of section.moduleIds) names.set(id, sectionName(i))
  })
  return names
}

function cardFor(
  entity: EntityData,
  componentId: string,
  live: LiveGrid | null,
): BoardCard {
  const grid = entity.powerGrid
  const base = {
    componentId,
    code: shortCode(componentId),
    typeId: null,
    draw: 0n,
    makes: 0n,
  }

  if (grid?.generators[componentId]) {
    const generator = live?.generators[componentId]
    return {
      ...base,
      // The output now, not the rated maximum: on a `pools` grid, fuel
      // volatility can bring a running generator below its maximum
      makes: generator?.outputMw ?? 0n,
      fallbackName: 'Generator',
      lamp: GENERATOR_LAMP[generator?.status ?? 'off'],
    }
  }

  if (grid && grid.fuelSources[componentId] !== undefined) {
    const source = live?.sources[componentId]
    const empty = (source?.fuelNow ?? 0n) === 0n
    // Fuel left but nothing drawing on it (main breaker off, no generator
    // running, nothing switched on) is Idle, not Feeding
    const feeding = !empty && (source?.perHour ?? 0n) > 0n
    return {
      ...base,
      fallbackName: 'Fuel bay',
      lamp: feeding ? 'on' : empty ? 'wait' : 'off',
    }
  }

  const state = live?.modules[componentId]
  const inventory = entity.inventories.find(
    (i) => i.componentId === componentId,
  )
  const generic = entity.genericModules.find(
    (m) => m.componentId === componentId,
  )
  const typeId = inventory?.typeId ?? generic?.typeId ?? null
  const known = !!(inventory || generic)
  const fallbackName =
    inventory?.name ?? generic?.name ?? (inventory ? 'Airlock' : 'Module')

  if (state) {
    return {
      ...base,
      typeId,
      fallbackName,
      lamp: MODULE_LAMP[state.status],
      draw: state.draw,
    }
  }

  // In the layout but not on the grid: no breaker to show
  const component = entity.components.find((c) => c.id === componentId)
  return {
    ...base,
    typeId,
    fallbackName: known ? fallbackName : (component?.kind ?? 'Component'),
    lamp: null,
  }
}

const section = (
  id: string,
  name: string,
  code: string,
  cards: BoardCard[],
): BoardSection => ({ id, name, code, cards, drawMw: sumDraw(cards) })

/**
 * The breaker board: one column per layout section, in layout order, with a
 * card per grid component. Then, when there are any: grid components that are
 * in no section ("Not in a section", or "Modules" with no layout at all), and
 * components with no breaker (in the layout but not on the grid), listed
 * apart so nothing is hidden. The grid component itself is left out: it is
 * the main breaker, which the identity panel shows.
 */
export function buildBoard(
  entity: EntityData,
  live: LiveGrid | null,
): BoardSection[] {
  const grid = entity.powerGrid
  // The grid component is the main breaker, shown in the identity panel
  const gridIds = new Set(
    entity.components
      .filter((c) => c.kind === GRID_COMPONENT_KIND)
      .map((c) => c.id),
  )
  const placed = new Set<string>()
  const noBreaker: BoardCard[] = []
  const sections = (entity.layout?.sections ?? []).map((layoutSection, i) => {
    const cards: BoardCard[] = []
    for (const id of layoutSection.moduleIds) {
      if (gridIds.has(id)) continue
      placed.add(id)
      const card = cardFor(entity, id, live)
      if (card.lamp === null) noBreaker.push(card)
      else cards.push(card)
    }
    return section(
      layoutSection.id,
      sectionName(i),
      shortCode(layoutSection.id),
      cards,
    )
  })

  const onGrid = grid
    ? [
        ...Object.keys(grid.generators),
        ...Object.keys(grid.fuelSources),
        ...Object.keys(grid.modules),
      ]
    : []
  const unplaced = onGrid.filter((id) => !placed.has(id))
  if (unplaced.length) {
    sections.push(
      section(
        'unplaced',
        sections.length ? 'Not in a section' : 'Modules',
        '',
        unplaced.map((id) => cardFor(entity, id, live)),
      ),
    )
  }
  if (noBreaker.length) {
    sections.push(section('no-breaker', 'No breaker', '', noBreaker))
  }
  return sections
}

/** Every airlock (inventory component), with the section it is in. */
export function buildAirlocks(entity: EntityData): AirlockRow[] {
  const sectionOf = sectionNames(entity)
  return entity.inventories.map((inventory) => ({
    componentId: inventory.componentId,
    code: shortCode(inventory.componentId),
    typeId: inventory.typeId,
    sectionName: sectionOf.get(inventory.componentId) ?? null,
    inventory,
  }))
}

/** The big state lamp in the identity panel. */
export function gridLamp(summary: GridSummary | null): {
  lamp: Lamp
  label: string
} {
  if (!summary) return { lamp: 'off', label: 'No grid' }
  return GRID_STATUS[summary.status]
}

/**
 * The console's tabs, in rail order: Dapp (when there is one), Overview,
 * Airlock (when there is an inventory) and Settings (writers only).
 */
export function consoleTabs({
  hasDapp,
  forceDapp,
  hasInventory,
  writer,
}: {
  hasDapp: boolean
  forceDapp: boolean
  hasInventory: boolean
  writer: boolean
}): ConsoleTab[] {
  return [
    ...(hasDapp || forceDapp ? (['dapp'] as const) : []),
    'overview',
    ...(hasInventory ? (['airlock'] as const) : []),
    ...(writer ? (['settings'] as const) : []),
  ]
}
