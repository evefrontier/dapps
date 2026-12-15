import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import { fetchOwnedManifests } from '../entity/entity'
import type { EntityManifest } from '../entity/types'
import { useSmartObject } from '../entity/useSmartObject'
import { useConnection } from '../wallet/useConnection'
import { manifestQueryKeys } from './useEntityManifest'

/**
 * Hook for the manifests the connected wallet authors (holds the
 * `ManifestCap` of): the ones it can attach to an Assembly.
 *
 * The list changes only through the wallet's own actions, so it has no
 * subscription. It sits under {@link ENTITY_MANIFEST_QUERY_KEY}, so
 * invalidating the manifest queries after an action refreshes it too.
 *
 * @category Hooks - Access
 * @param options.enabled - False skips the fetch (default true), for views
 *   that don't offer attaching
 * @returns The React Query result; `data` is undefined until loaded, and is
 *   empty when no wallet is connected
 */
export function useOwnedManifests(
  options: { enabled?: boolean } = {},
): UseQueryResult<EntityManifest[], Error> {
  const { tenant } = useSmartObject()
  const { currentAccount } = useConnection()
  const address = currentAccount?.address ?? null

  return useQuery({
    queryKey: [...manifestQueryKeys.owned, address, tenant],
    queryFn: () =>
      address ? fetchOwnedManifests(address, tenant || undefined) : [],
    enabled: !!address && (options.enabled ?? true),
  })
}
