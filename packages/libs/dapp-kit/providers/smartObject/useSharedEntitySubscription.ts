import { useCallback, useRef, useSyncExternalStore } from 'react'
import type { SubscriptionStatus, UpdateTransport } from '../../utils/constants'
import type { StreamEvent } from '../../utils/events/graphqlEventStream'
import { connectEntitySubscription } from './useEntitySubscription'

interface Shared {
  status: SubscriptionStatus
  refs: number
  listeners: Set<() => void>
  stop: () => void
}

/** One open subscription per object, however many components use it. */
const shared = new Map<string, Shared>()

/**
 * {@link useEntitySubscription} for an object many components watch (a
 * manifest, read by several hooks at once): the first subscriber opens the
 * stream, the rest share it, and the last one to leave closes it. Without
 * this each caller opened its own stream and refetched on every event.
 *
 * The first subscriber's `refetch` is the one used; callers of one object
 * must refetch the same query.
 */
export function useSharedEntitySubscription({
  transport,
  entityId,
  tenant,
  refetch,
  listEventTypes,
  isTargetEvent,
}: {
  transport: UpdateTransport
  entityId: string | null
  tenant: string | undefined
  refetch: () => Promise<void>
  listEventTypes: (tenant?: string) => string[]
  isTargetEvent: (event: StreamEvent, entityId: string) => boolean
}): SubscriptionStatus {
  const key =
    transport === 'subscription' && entityId
      ? `${tenant ?? ''}:${entityId}`
      : null
  const latest = useRef({ refetch, listEventTypes, isTargetEvent })
  latest.current = { refetch, listEventTypes, isTargetEvent }

  const subscribe = useCallback(
    (listener: () => void) => {
      if (!key || !entityId) return () => {}
      let entry = shared.get(key)
      if (!entry) {
        const created: Shared = {
          status: 'off',
          refs: 0,
          listeners: new Set(),
          stop: () => {},
        }
        shared.set(key, created)
        entry = created
        created.stop = connectEntitySubscription({
          tenant,
          entityId,
          listEventTypes: (t) => latest.current.listEventTypes(t),
          isTargetEvent: (event, id) => latest.current.isTargetEvent(event, id),
          refetch: () => latest.current.refetch(),
          onStatus: (status) => {
            created.status = status
            for (const l of created.listeners) l()
          },
        })
      }
      entry.refs++
      entry.listeners.add(listener)
      return () => {
        entry.listeners.delete(listener)
        if (--entry.refs === 0) {
          entry.stop()
          shared.delete(key)
        }
      }
    },
    [key, entityId, tenant],
  )

  return useSyncExternalStore(
    subscribe,
    () => (key ? (shared.get(key)?.status ?? 'off') : 'off'),
    () => 'off',
  )
}
