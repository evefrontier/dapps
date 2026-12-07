import {
  dAppKit,
  type EntityData,
  fetchProjectedSnapshot,
} from '@evefrontier/dapp-kit'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { snapshotExpiresAt, type TimedSnapshot } from './liveGrid'

/** Read again at least this often, in case a grid event is missed. */
const BACKSTOP_MS = 60_000
/** Past a run-out, wait this long for the chain's clock to pass it too. */
const RUN_OUT_MARGIN_MS = 2_000

/**
 * The chain's projection of the entity's grid, read again whenever the grid
 * changes (the entity is refetched on every grid event), when the earliest
 * pool runs out, and on a slow backstop. Null while loading, for a grid with
 * no snapshot (`fuelFactor` maths) and when the read fails; the console then
 * projects the grid itself.
 */
export function useGridSnapshot(
  entity: EntityData | null,
  tenant: string,
): TimedSnapshot | null {
  const grid = entity?.powerGrid
  const entityId = entity?.id ?? ''
  const { data } = useQuery({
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
    enabled: grid?.model === 'pools',
    // Keep the last projection on screen while the next one loads
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    refetchInterval: (query) => {
      const snapshot = query.state.data?.snapshot
      const expires = snapshot ? snapshotExpiresAt(snapshot) : null
      if (expires === null) return BACKSTOP_MS
      const wait = expires - Date.now() + RUN_OUT_MARGIN_MS
      // Still past its run-out: the read after it failed, so back off
      if (wait <= 0) return BACKSTOP_MS
      return Math.min(wait, BACKSTOP_MS)
    },
  })
  return grid?.model === 'pools' ? (data ?? null) : null
}
