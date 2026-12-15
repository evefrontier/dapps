import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { dAppKit } from '../config/dapp-kit'
import type { EntityData } from '../types'
import { fetchProjectedSnapshot } from '../utils/gridSnapshot'
import { snapshotExpiresAt, type TimedSnapshot } from '../utils/liveGrid'
import { tryGetWorldCallPackageId } from '../utils/mvr/worldTypes'

/** Read again at least this often, in case a grid event is missed. */
const BACKSTOP_MS = 60_000
/** Past a run-out, wait this long for the chain's clock to pass it too. */
const RUN_OUT_MARGIN_MS = 2_000

/**
 * The chain's projection of the entity's grid, read again whenever the grid
 * changes (the entity is refetched on every grid event), when the earliest
 * pool runs out, and on a slow backstop. Null while loading, for a grid with
 * no snapshot (`fuelFactor` maths), on a tier with no call package in the MVR
 * snapshot, and when the last read failed; {@link liveGrid} then projects
 * the grid locally.
 *
 * @category Hooks - Power
 */
export function useGridSnapshot(
  entity: EntityData | null,
  tenant: string,
): TimedSnapshot | null {
  const grid = entity?.powerGrid
  const entityId = entity?.id ?? ''
  const enabled =
    grid?.model === 'pools' &&
    tryGetWorldCallPackageId('power', tenant) !== null
  const { data, isError } = useQuery({
    // The grid as last settled: any change to it means a new projection
    queryKey: ['gridSnapshot', tenant, entityId, JSON.stringify(grid ?? null)],
    queryFn: async (): Promise<TimedSnapshot> => ({
      snapshot: await fetchProjectedSnapshot(
        dAppKit.getClient(),
        entityId,
        tenant,
      ),
      atMs: Date.now(),
    }),
    enabled,
    // Keep the last projection on screen while the next one loads
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    refetchInterval: (query) => {
      const snapshot = query.state.data?.snapshot
      const now = Date.now()
      // A run-out we're past but the chain wasn't when it answered: its clock
      // is behind ours, so ask again soon rather than at the backstop
      if (
        snapshot &&
        query.state.status !== 'error' &&
        snapshot.pools.some(
          (pool) => pool.runOutMs !== null && pool.runOutMs <= BigInt(now),
        )
      ) {
        return RUN_OUT_MARGIN_MS
      }
      const expires = snapshot ? snapshotExpiresAt(snapshot, now) : null
      if (expires === null) return BACKSTOP_MS
      return Math.min(expires - now + RUN_OUT_MARGIN_MS, BACKSTOP_MS)
    },
  })
  // A failed refetch keeps the last data, which may be past its run-out by now
  return enabled && !isError ? (data ?? null) : null
}
