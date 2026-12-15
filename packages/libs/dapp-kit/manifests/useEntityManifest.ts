import {
  type UseQueryResult,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useCallback } from 'react'
import { backstopInterval } from '../config/constants'
import { fetchManifest } from '../entity/entity'
import {
  isEventForManifest,
  manifestEventTypes,
} from '../entity/events/entityEvents'
import { useSharedEntitySubscription } from '../entity/provider/useSharedEntitySubscription'
import type { EntityManifest } from '../entity/types'
import { useSmartObject } from '../entity/useSmartObject'

/** Prefix of every manifest query key, for invalidating or updating them. @category Hooks - Access */
export const ENTITY_MANIFEST_QUERY_KEY = 'entityManifest'

/**
 * Query keys of the manifest reads, each a prefix to invalidate or update them
 * by: `byId(manifestId)` for one manifest ({@link useEntityManifest}),
 * `owned` for the manifests a wallet authors ({@link useOwnedManifests}) and
 * `member` for those listing its characters ({@link useMemberManifests}), the
 * last two for every wallet and tenant.
 *
 * @category Hooks - Access
 */
export const manifestQueryKeys = {
  byId: (manifestId: string | null) =>
    [ENTITY_MANIFEST_QUERY_KEY, manifestId] as const,
  owned: [ENTITY_MANIFEST_QUERY_KEY, 'owned'] as const,
  member: [ENTITY_MANIFEST_QUERY_KEY, 'member'] as const,
}

/**
 * Hook for the manifest attached to the selected entity (its Policy's
 * `manifest`): the name and every character on it.
 *
 * A manifest is shared, so its list can change while the entity does not. It
 * is kept up to date by the provider's `updateTransport`: with
 * `subscription` (the default), by the manifest's own events
 * (`CharactersAdded`, `CharactersRemoved`, …) over the GraphQL subscription,
 * with slow polling as a backstop (one stream is shared by every caller); with `polling`, or once the subscription
 * has failed, by polling.
 *
 * @category Hooks - Access
 * @returns The React Query result; `data` is null when no manifest is
 *   attached or the object isn't a manifest
 */
export function useEntityManifest(): UseQueryResult<
  EntityManifest | null,
  Error
> {
  const { entity, tenant, updateTransport } = useSmartObject()
  const queryClient = useQueryClient()
  const manifestId = entity?.manifestId ?? null

  const refetchOnEvent = useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: manifestQueryKeys.byId(manifestId),
      }),
    [queryClient, manifestId],
  )
  const subscriptionStatus = useSharedEntitySubscription({
    transport: updateTransport,
    entityId: manifestId,
    tenant: tenant || undefined,
    refetch: refetchOnEvent,
    listEventTypes: manifestEventTypes,
    isTargetEvent: isEventForManifest,
  })

  return useQuery({
    queryKey: manifestQueryKeys.byId(manifestId),
    queryFn: () => (manifestId ? fetchManifest(manifestId) : null),
    enabled: !!manifestId,
    refetchInterval:
      backstopInterval(updateTransport, subscriptionStatus) || false,
  })
}
