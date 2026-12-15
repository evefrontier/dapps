import type { WorldPackageVersionsClient } from '@evefrontier/wallet-core/tenant'
// Types only: the SDK's entry point also loads Node-only config code
// (`node:fs`, `node:url`), which throws in the browser
import type {
  FuelAmount,
  PowerStatus,
  ProjectedBay,
  ProjectedPool,
  ProjectedSnapshot,
} from '@evefrontier/world-sdk'
import { type BcsType, bcs } from '@mysten/sui/bcs'
import type { ClientWithCoreApi } from '@mysten/sui/client'
import { Transaction } from '@mysten/sui/transactions'
import { resolveWorldCallPackageId } from '../config/worldTypes'

/** Any address will do: the read is simulated, so nothing signs or pays. */
const READ_SENDER = '0x0'

// BCS of `power_grid::GridSnapshot`, as `@evefrontier/world-sdk`'s
// `parseProjectedSnapshot` decodes it

const FuelBcs = bcs.struct('Fuel', {
  fuel_type: bcs.option(bcs.u64()),
  quantity: bcs.u64(),
  impulse: bcs.u64(),
  containment_burden: bcs.u64(),
  volatility: bcs.u64(),
  thermal_inefficiency: bcs.u64(),
  unit_volume: bcs.u64(),
})

const PowerStatusBcs = bcs.enum('PowerStatus', {
  Online: null,
  Off: null,
  GridOff: null,
  NoPower: null,
  NoFuel: null,
  BaysOffline: null,
})

const PoolViewBcs = bcs.struct('PoolView', {
  fuel: FuelBcs,
  run_out_ms: bcs.option(bcs.u64()),
  burn_rate: bcs.u64(),
})

const FuelBayStateBcs = bcs.struct('FuelBayState', {
  capacity: bcs.u64(),
  containment_rating: bcs.u64(),
  online: bcs.bool(),
  fuel: FuelBcs,
})

const ModuleViewBcs = bcs.struct('ModuleView', {
  state: bcs.struct('ModuleState', {
    module_spec: bcs.struct('ModulePowerSpec', {
      power_req: bcs.u64(),
      draw_kind: bcs.enum('DrawKind', { Firm: null, Elastic: null }),
      priority: bcs.u64(),
      line_loss: bcs.u64(),
    }),
    desired_online: bcs.bool(),
    active_draw_at_last_settled: bcs.u64(),
  }),
  status: PowerStatusBcs,
})

const GeneratorViewBcs = bcs.struct('GeneratorView', {
  state: bcs.struct('GeneratorState', {
    fuel_type: bcs.u64(),
    selectable_fuel_types: bcs.vector(bcs.u64()),
    max_output_mw: bcs.u64(),
    impulse_limit: bcs.u64(),
    volatility_limit: bcs.u64(),
    online: bcs.bool(),
  }),
  status: PowerStatusBcs,
  output_mw: bcs.u64(),
})

/** A Move `VecMap<u64, V>` */
function u64Map<T, Input>(value: BcsType<T, Input>) {
  return bcs.struct('VecMap', {
    contents: bcs.vector(bcs.struct('Entry', { key: bcs.u64(), value })),
  })
}

const SnapshotBcs = bcs.struct('GridSnapshot', {
  on: bcs.bool(),
  capacity_mw: bcs.u64(),
  used_mw: bcs.u64(),
  pools: u64Map(PoolViewBcs),
  bays: u64Map(FuelBayStateBcs),
  modules: u64Map(ModuleViewBcs),
  generators: u64Map(GeneratorViewBcs),
  stashed: u64Map(FuelBcs),
})

type Fuel = typeof FuelBcs.$inferType

const fuelAmount = (fuel: Fuel): FuelAmount => ({
  fuelType: fuel.fuel_type == null ? null : BigInt(fuel.fuel_type),
  quantity: BigInt(fuel.quantity),
  impulse: BigInt(fuel.impulse),
  containmentBurden: BigInt(fuel.containment_burden),
  volatility: BigInt(fuel.volatility),
  thermalInefficiency: BigInt(fuel.thermal_inefficiency),
  unitVolume: BigInt(fuel.unit_volume),
})

const POWER_STATUS: Record<
  (typeof PowerStatusBcs.$inferType)['$kind'],
  PowerStatus
> = {
  Online: 'online',
  Off: 'off',
  GridOff: 'gridOff',
  NoPower: 'noPower',
  NoFuel: 'noFuel',
  BaysOffline: 'baysOffline',
}

/**
 * Decode the BCS return value of `power_grid::projected_snapshot`; the same
 * result as `parseProjectedSnapshot` from `@evefrontier/world-sdk`.
 *
 * @category Utilities - Power
 */
export function parseProjectedSnapshot(bytes: Uint8Array): ProjectedSnapshot {
  const snapshot = SnapshotBcs.parse(bytes)
  return {
    on: snapshot.on,
    capacityMw: BigInt(snapshot.capacity_mw),
    usedMw: BigInt(snapshot.used_mw),
    pools: snapshot.pools.contents.map(
      ({ key, value }): ProjectedPool => ({
        ...fuelAmount(value.fuel),
        poolFuelType: BigInt(key),
        runOutMs: value.run_out_ms == null ? null : BigInt(value.run_out_ms),
        burnRate: BigInt(value.burn_rate),
      }),
    ),
    bays: snapshot.bays.contents.map(
      ({ key, value }): ProjectedBay => ({
        fuelBayId: BigInt(key),
        capacity: BigInt(value.capacity),
        containmentRating: BigInt(value.containment_rating),
        online: value.online,
        ...fuelAmount(value.fuel),
      }),
    ),
    modules: snapshot.modules.contents.map(({ key, value }) => ({
      moduleId: BigInt(key),
      powerReq: BigInt(value.state.module_spec.power_req),
      drawKind:
        value.state.module_spec.draw_kind.$kind === 'Firm' ? 'firm' : 'elastic',
      priority: BigInt(value.state.module_spec.priority),
      lineLoss: BigInt(value.state.module_spec.line_loss),
      desiredOnline: value.state.desired_online,
      drawMw: BigInt(value.state.active_draw_at_last_settled),
      status: POWER_STATUS[value.status.$kind],
    })),
    generators: snapshot.generators.contents.map(({ key, value }) => ({
      generatorId: BigInt(key),
      fuelType: BigInt(value.state.fuel_type),
      selectableFuelTypes: value.state.selectable_fuel_types.map((t) =>
        BigInt(t),
      ),
      maxOutputMw: BigInt(value.state.max_output_mw),
      impulseLimit: BigInt(value.state.impulse_limit),
      volatilityLimit: BigInt(value.state.volatility_limit),
      online: value.state.online,
      status: POWER_STATUS[value.status.$kind],
      outputMw: BigInt(value.output_mw),
    })),
    stashed: snapshot.stashed.contents.map(({ key, value }) => ({
      fuelBayId: BigInt(key),
      ...fuelAmount(value),
    })),
  }
}

/**
 * An entity's power grid as `power_grid::projected_snapshot` returns it: the
 * whole grid as it stands at the chain's clock, with the burn since the last
 * settle, run-outs and trips applied on chain. Simulated, so it costs nothing
 * and needs no wallet.
 *
 * @category Utilities - Power
 * @param client - Sui gRPC client for the entity's network; it also finds the
 *   latest version of the world's power package
 * @param entityId - The entity's object id; it must have a power grid
 * @param tenant - Tenant whose world tier to call
 * @throws If the call fails, e.g. the entity has no power grid
 */
export async function fetchProjectedSnapshot(
  client: ClientWithCoreApi & WorldPackageVersionsClient,
  entityId: string,
  tenant?: string,
): Promise<ProjectedSnapshot> {
  const packageId = await resolveWorldCallPackageId(client, 'power', tenant)
  const tx = new Transaction()
  tx.setSender(READ_SENDER)
  tx.moveCall({
    target: `${packageId}::power_grid::projected_snapshot`,
    arguments: [tx.object(entityId), tx.object.clock()],
  })
  const res = await client.core.simulateTransaction({
    transaction: tx,
    include: { commandResults: true },
  })
  if (res.FailedTransaction) {
    throw new Error(
      res.FailedTransaction.status.error?.message ??
        'projected_snapshot simulation failed',
    )
  }
  const bytes = res.commandResults?.[0]?.returnValues[0]?.bcs
  if (!bytes) throw new Error('projected_snapshot returned nothing')
  return parseProjectedSnapshot(bytes)
}
