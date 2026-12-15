import type { PowerStatus, ProjectedSnapshot } from '@evefrontier/world-sdk'

import type { EntityPowerGrid } from '../entity/types'
import { burnBreakdown, normalizeFuel, normalizeMw, projectGrid } from './fuel'
import {
  type GeneratorState,
  type GeneratorStatus,
  type GridSummary,
  generatorStates,
  gridSummary,
  type ModuleState,
  moduleStates,
  type NoPowerReason,
} from './grid'

/**
 * The grid as it stands now, for display. From the
 * chain's own projection (`power_grid::projected_snapshot`) when there is
 * one; otherwise from dapp-kit's port of the contract maths, which is all a
 * `fuelFactor` grid or a failed read has.
 *
 * A snapshot holds until the earliest pool run-out or the next change to the
 * grid: statuses, draws and outputs are fixed till then, and each pool's fuel
 * falls at its burn rate, which is all that is projected here. The snapshot
 * is fetched again at the run-out and on every grid event.
 */

/**
 * A snapshot and when it was read (ms since the epoch, local clock).
 *
 * @category Utilities - Power
 */
export interface TimedSnapshot {
  snapshot: ProjectedSnapshot
  atMs: number
}

/**
 * A generator as {@link liveGrid} sees it now.
 *
 * @category Utilities - Power
 */
export interface LiveGenerator extends GeneratorState {
  /** What it sends out now, fixed point at 10^4; 0 unless running */
  outputMw: bigint
}

/**
 * The grid now, as {@link liveGrid} returns it.
 *
 * @category Utilities - Power
 */
export interface LiveGrid {
  /** Whether the grid is on now, a trip included */
  on: boolean
  summary: GridSummary
  /** By component id */
  modules: Record<string, ModuleState>
  /** By component id */
  generators: Record<string, LiveGenerator>
  /** By fuel bay component id, at the grid's fuel scale: draw per hour and fuel now */
  sources: Record<string, { perHour: bigint; fuelNow: bigint }>
  /**
   * While the grid is off (a trip included): what switching it on would meet.
   * Null while on, and on a `fuelFactor` grid.
   */
  powerOn: PowerOnCheck | null
}

/**
 * What Power on would meet, decided on the grid's raw MW: `normalizeMw`
 * truncates, so a need just over the output, or an output under 10^-4 MW,
 * would read as a fit or as zero at display scale.
 *
 * @category Utilities - Power
 */
export interface PowerOnCheck {
  /**
   * `set_power_grid` ends in `regrant`, which trips the grid straight back
   * off: the Firm modules switched on need more than the generators make,
   * On/Off aside (`desired_firm_mw > capacity_mw`)
   */
  trips: boolean
  /** The generators make nothing: the grid comes on but nothing gets power */
  noOutput: boolean
}

const U64_MAX = (1n << 64n) - 1n

/**
 * `desired_firm_mw`: what the Firm modules switched on need, raw, saturating
 * at `U64_MAX` like the contract. `fuel.ts` has a private port for the
 * parsed grid; this one also takes the snapshot's module shape.
 */
function desiredFirmMw(
  modules: { desiredOnline: boolean; firm: boolean; powerReq: bigint }[],
): bigint {
  return modules.reduce(
    (sum, m) =>
      m.desiredOnline && m.firm ? min(sum + m.powerReq, U64_MAX) : sum,
    0n,
  )
}

/** What Power on would meet, from raw need and output; null while on. */
function powerOnCheck(
  on: boolean,
  needRaw: bigint,
  outputRaw: bigint,
): PowerOnCheck | null {
  if (on) return null
  return { trips: needRaw > outputRaw, noOutput: outputRaw === 0n }
}

const MS_PER_SECOND = 1_000n
const SECONDS_PER_HOUR = 3_600n

const min = (a: bigint, b: bigint) => (a < b ? a : b)
const max = (a: bigint, b: bigint) => (a > b ? a : b)

/**
 * The grid now: from `timed` when it is set and the grid follows the `pools`
 * maths, otherwise projected locally from the grid as last settled.
 *
 * @category Utilities - Power
 */
export function liveGrid(
  grid: EntityPowerGrid,
  timed: TimedSnapshot | null,
  nowMs: number,
): LiveGrid {
  if (timed && grid.model === 'pools') {
    return fromSnapshot(grid, timed, nowMs)
  }
  return projected(grid, nowMs)
}

function projected(grid: EntityPowerGrid, nowMs: number): LiveGrid {
  const projection = projectGrid(grid, nowMs)
  const generators: Record<string, LiveGenerator> = {}
  for (const state of generatorStates(grid, nowMs)) {
    generators[state.componentId] = {
      ...state,
      outputMw:
        state.status === 'running'
          ? normalizeMw(grid, projection.outputs[state.componentId] ?? 0n)
          : 0n,
    }
  }
  const modules: Record<string, ModuleState> = {}
  for (const state of moduleStates(grid, nowMs)) {
    modules[state.componentId] = state
  }
  const firm = desiredFirmMw(
    Object.values(grid.modules).map((m) => ({
      desiredOnline: m.desiredOnline,
      firm: m.drawKind === 'Firm',
      powerReq: BigInt(m.powerReq),
    })),
  )
  return {
    on: projection.on,
    summary: gridSummary(grid, nowMs),
    modules,
    generators,
    sources: burnBreakdown(grid, nowMs).sources,
    // The trip rule is the `pools` contract's; a `fuelFactor` grid has none
    powerOn:
      grid.model === 'pools'
        ? powerOnCheck(projection.on, firm, projection.capacityMw)
        : null,
  }
}

/** A pool's fuel `elapsedMs` after the snapshot, burning at its rate; none once it has run out. */
function poolFuelAt(
  pool: ProjectedSnapshot['pools'][number],
  elapsedMs: bigint,
  nowMs: bigint,
): bigint {
  // The chain's clock against ours, so it can snap to 0 a little before or
  // after the countdown gets there; deliberate, so a pool the chain has run
  // dry never shows fuel left on a slow or skewed local clock
  if (pool.runOutMs !== null && nowMs >= pool.runOutMs) return 0n
  return max(pool.quantity - (pool.burnRate * elapsedMs) / MS_PER_SECOND, 0n)
}

const GENERATOR_STATUS: Record<PowerStatus, GeneratorStatus> = {
  online: 'running',
  off: 'off',
  gridOff: 'mainOff',
  noPower: 'stopped',
  noFuel: 'stopped',
  baysOffline: 'stopped',
}

function fromSnapshot(
  grid: EntityPowerGrid,
  { snapshot, atMs }: TimedSnapshot,
  nowMs: number,
): LiveGrid {
  const now = BigInt(Math.floor(nowMs))
  const elapsed = max(now - BigInt(Math.floor(atMs)), 0n)

  // Fuel now and burn per second, by fuel type
  const pools = new Map(
    snapshot.pools.map((pool) => [
      pool.poolFuelType,
      { pool, now: poolFuelAt(pool, elapsed, now) },
    ]),
  )
  let fuelNow = 0n
  let burnPerSecond = 0n
  let stopsAt: bigint | null = null
  for (const { pool, now: left } of pools.values()) {
    fuelNow += left
    if (left === 0n) continue
    burnPerSecond += pool.burnRate
    // The grid stops burning at its last run-out. The chain steps each pool's
    // `run_out_ms` through the others' run-outs and any trip they cause, and
    // leaves it unset on a pool that stops burning before it runs dry
    if (pool.runOutMs !== null) {
      stopsAt = stopsAt === null ? pool.runOutMs : max(stopsAt, pool.runOutMs)
    }
  }
  const burning = burnPerSecond > 0n

  const generators: Record<string, LiveGenerator> = {}
  const impulses = new Set<bigint>()
  let outputMw = 0n
  for (const view of snapshot.generators) {
    const id = String(view.generatorId)
    const status = GENERATOR_STATUS[view.status]
    outputMw += view.outputMw
    generators[id] = {
      componentId: id,
      status,
      maxOutputMw: normalizeMw(grid, view.maxOutputMw),
      outputMw: status === 'running' ? normalizeMw(grid, view.outputMw) : 0n,
    }
    const pool = pools.get(view.fuelType)
    if (status === 'running' && pool && pool.pool.burnRate > 0n) {
      // `fuel_math::usable_impulse`: the pool's impulse, capped at the generator's limit
      impulses.add(min(pool.pool.impulse, view.impulseLimit))
    }
  }

  const live = gridState(snapshot, fuelNow)
  const modules: Record<string, ModuleState> = {}
  for (const view of snapshot.modules) {
    const id = String(view.moduleId)
    const powerReq = normalizeMw(grid, view.powerReq)
    const draw = normalizeMw(grid, view.drawMw)
    const state = (
      status: ModuleState['status'],
      reason: NoPowerReason | null = null,
    ): ModuleState => ({
      componentId: id,
      status,
      reason,
      drawKind: view.drawKind === 'elastic' ? 'Elastic' : 'Firm',
      powerReq,
      draw,
    })
    modules[id] = (() => {
      switch (view.status) {
        case 'off':
          return state('off')
        case 'gridOff':
          return state('mainOff', 'mainOff')
        case 'noFuel':
        // Its fuel sits only in bays switched off: none reaches the grid
        case 'baysOffline':
          return state('blocked', 'outOfFuel')
        case 'noPower':
          return state(
            'blocked',
            snapshot.capacityMw === 0n ? live.reason : 'notEnoughPower',
          )
        case 'online':
          return state(
            view.drawKind === 'elastic' && draw < powerReq
              ? 'reduced'
              : 'online',
          )
      }
    })()
  }

  const sources: LiveGrid['sources'] = {}
  for (const bay of snapshot.bays) {
    const pool = bay.fuelType === null ? undefined : pools.get(bay.fuelType)
    // An online bay holds its share of its pool, and feeds its burn by that share
    const fed = bay.online && pool && pool.pool.quantity > 0n
    sources[String(bay.fuelBayId)] = {
      perHour: fed
        ? (pool.pool.burnRate * SECONDS_PER_HOUR * bay.quantity) /
          pool.pool.quantity
        : 0n,
      fuelNow: fed
        ? (pool.now * bay.quantity) / pool.pool.quantity
        : bay.quantity,
    }
  }

  const drawMw = normalizeMw(grid, snapshot.usedMw)
  const totalOutput = normalizeMw(grid, outputMw)
  const capacity = BigInt(grid.fuelCapacity)
  const moduleList = Object.values(modules)
  const [impulse] = impulses
  return {
    on: snapshot.on,
    summary: {
      status: live.status,
      reason: live.reason,
      outputMw: totalOutput,
      drawMw,
      headroomMw:
        live.status === 'online' && totalOutput > drawMw
          ? totalOutput - drawMw
          : 0n,
      modulesOnline: moduleList.filter(
        (m) => m.status === 'online' || m.status === 'reduced',
      ).length,
      modulesTotal: moduleList.length,
      fuelSettled: normalizeFuel(grid, grid.fuelQuantity),
      fuelNow: normalizeFuel(grid, fuelNow),
      fuelCapacity: normalizeFuel(grid, capacity),
      fuelFraction: capacity > 0n ? Number(fuelNow) / Number(capacity) : 0,
      fuelBurnPerHour: burning
        ? normalizeFuel(grid, burnPerSecond * SECONDS_PER_HOUR)
        : 0n,
      msUntilEmpty:
        burning && stopsAt !== null && stopsAt > now
          ? Number(stopsAt - now)
          : null,
      fuelUnit: 'kg',
      burnImpulse:
        burning && impulses.size === 1 && impulse !== undefined
          ? normalizeFuel(grid, impulse)
          : null,
    },
    modules,
    generators,
    sources,
    // Each generator's `output_mw` holds whether the grid is on or not, so
    // their sum is the `capacity_mw` a Power on would regrant against
    powerOn: powerOnCheck(
      snapshot.on,
      desiredFirmMw(
        snapshot.modules.map((m) => ({
          desiredOnline: m.desiredOnline,
          firm: m.drawKind === 'firm',
          powerReq: m.powerReq,
        })),
      ),
      outputMw,
    ),
  }
}

/** Whether the grid is running now and, if not, why, as `gridSummary` reports it. */
function gridState(
  snapshot: ProjectedSnapshot,
  fuelNow: bigint,
): { status: GridSummary['status']; reason: NoPowerReason | null } {
  if (!snapshot.on) return { status: 'off', reason: 'mainOff' }
  if (fuelNow === 0n) return { status: 'noPower', reason: 'outOfFuel' }
  if (snapshot.capacityMw === 0n) {
    return { status: 'noPower', reason: 'generatorOff' }
  }
  return { status: 'online', reason: null }
}

/**
 * When the snapshot stops holding: the earliest pool run-out after `nowMs`, in
 * ms since the epoch; null when no pool runs out after it.
 *
 * @category Utilities - Power
 */
export function snapshotExpiresAt(
  snapshot: ProjectedSnapshot,
  nowMs: number,
): number | null {
  const now = BigInt(Math.floor(nowMs))
  let earliest: bigint | null = null
  for (const pool of snapshot.pools) {
    if (pool.runOutMs === null || pool.runOutMs <= now) continue
    earliest = earliest === null ? pool.runOutMs : min(earliest, pool.runOutMs)
  }
  return earliest === null ? null : Number(earliest)
}
