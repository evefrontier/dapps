import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { EntityManifest } from '../types'
import { fetchManifestsListing } from '../utils/entity'
import { ENTITY_MANIFEST_QUERY_KEY } from './useEntityManifest'
import { useSmartObject } from './useSmartObject'

/**
 * Hook for the manifests that list any of the given characters, whoever
 * authored them. Finding them scans the `CharactersAdded` events (there is
 * no index from a character to its manifests): the whole history the first
 * time, then only what is new (see {@link fetchManifestsListing}). It reads
 * once and refreshes only when invalidated, after a create, attach or detach.
 *
 * @category Hooks - Access
 * @param characterIds - Character entity ids to look for, e.g. every
 *   character of the connected wallet; undefined or empty skips the fetch
 * @param options.enabled - False skips the fetch (default true)
 * @returns The React Query result
 */
export function useMemberManifests(
  characterIds: string[] | undefined,
  options: { enabled?: boolean } = {},
): UseQueryResult<EntityManifest[], Error> {
  const { tenant } = useSmartObject()
  const ids = characterIds ? [...characterIds].sort() : []

  return useQuery({
    queryKey: [ENTITY_MANIFEST_QUERY_KEY, 'member', ids, tenant],
    queryFn: () => fetchManifestsListing(ids, tenant || undefined),
    enabled: ids.length > 0 && (options.enabled ?? true),
    staleTime: 60_000,
  })
}
