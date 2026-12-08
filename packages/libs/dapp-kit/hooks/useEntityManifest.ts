import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { EntityManifest } from '../types'
import { fetchManifest } from '../utils/entity'
import { useSmartObject } from './useSmartObject'

const MANIFEST_REFETCH_MS = 15_000

/**
 * Hook for the manifest attached to the selected entity (its Policy's
 * `manifest`): the name and every character on it. A manifest is shared, so
 * its list can change while the entity does not; it is read again every 15
 * seconds and whenever the entity is refetched.
 *
 * @category Hooks - Access
 * @returns The React Query result; `data` is null when no manifest is
 *   attached or the object isn't a manifest
 */
export function useEntityManifest(): UseQueryResult<
  EntityManifest | null,
  Error
> {
  const { entity } = useSmartObject()
  const manifestId = entity?.manifestId ?? null
  return useQuery({
    queryKey: ['entityManifest', manifestId, entity?.version],
    queryFn: () => (manifestId ? fetchManifest(manifestId) : null),
    enabled: !!manifestId,
    refetchInterval: MANIFEST_REFETCH_MS,
  })
}
