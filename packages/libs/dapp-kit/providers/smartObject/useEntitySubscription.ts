import { useEffect, useRef, useState } from 'react'
import {
  getGraphqlSubscriptionAuthToken,
  getSuiGraphqlSubscriptionEndpoint,
  type SubscriptionStatus,
  type UpdateTransport,
} from '../../utils/constants'
import { entityEventTypes } from '../../utils/events/entityEvents'
import { startEntitySubscription } from '../../utils/events/entitySubscription'
import type { StreamEvent } from '../../utils/events/graphqlEventStream'
import { createGraphqlSseEventStreamClient } from '../../utils/events/sseClient'
import { createLogger } from '../../utils/logger'

const log = createLogger()

/**
 * Opens one GraphQL subscription for an object's events and refetches when
 * one names it. Reports its status; once it is `live` it also refetches, to
 * catch up on anything between the initial fetch and the connection.
 *
 * @returns Stops the subscription
 */
export function connectEntitySubscription({
  tenant,
  entityId,
  listEventTypes,
  isTargetEvent,
  refetch,
  onStatus,
}: {
  tenant: string | undefined
  entityId: string
  listEventTypes: (tenant?: string) => string[]
  isTargetEvent?:
    | ((event: StreamEvent, entityId: string) => boolean)
    | undefined
  refetch: () => Promise<void>
  onStatus: (status: SubscriptionStatus) => void
}): () => void {
  let eventTypes: string[]
  try {
    eventTypes = listEventTypes(tenant)
  } catch (error) {
    log.warn(
      '[DappKit] No world packages to subscribe to; falling back to polling',
      error,
    )
    onStatus('failed')
    return () => {}
  }

  let subscription: ReturnType<typeof startEntitySubscription> | null = null
  const client = createGraphqlSseEventStreamClient({
    url: getSuiGraphqlSubscriptionEndpoint(),
    authToken: getGraphqlSubscriptionAuthToken(),
    onUnsupported: (error) => subscription?.fail(error),
  })
  subscription = startEntitySubscription({
    client,
    eventTypes,
    entityId,
    ...(isTargetEvent && {
      isTargetEvent: (event: StreamEvent) => isTargetEvent(event, entityId),
    }),
    refetch,
    onStatus: (s) => {
      onStatus(s)
      if (s === 'live') refetch()
    },
  })

  return () => {
    subscription?.stop()
    client.dispose()
  }
}

/**
 * Subscribes to the selected entity's inventory and power events (or, with
 * `listEventTypes` and `isTargetEvent`, another object's events, such as a
 * manifest's) over the GraphQL subscription endpoint and refetches when one
 * arrives. `off` with
 * the `polling` transport or before the entity has loaded; `failed` once the
 * subscription has failed, until the entity or transport changes.
 */
export function useEntitySubscription({
  transport,
  entityId,
  tenant,
  refetch,
  listEventTypes = entityEventTypes,
  isTargetEvent,
}: {
  transport: UpdateTransport
  entityId: string | null
  tenant: string | undefined
  refetch: () => Promise<void>
  /** The event types to stream; the entity's inventory and power events by default */
  listEventTypes?: (tenant?: string) => string[]
  /** Whether an event is about `entityId`; by default, an entity event naming it */
  isTargetEvent?: (event: StreamEvent, entityId: string) => boolean
}): SubscriptionStatus {
  const [status, setStatus] = useState<SubscriptionStatus>('off')
  // The latest refetch, without resubscribing when its identity changes
  const refetchRef = useRef(refetch)
  refetchRef.current = refetch
  const listRef = useRef(listEventTypes)
  listRef.current = listEventTypes
  const targetRef = useRef(isTargetEvent)
  targetRef.current = isTargetEvent

  useEffect(() => {
    if (transport !== 'subscription' || !entityId) {
      setStatus('off')
      return
    }

    return connectEntitySubscription({
      tenant,
      entityId,
      listEventTypes: (t) => listRef.current(t),
      isTargetEvent: targetRef.current
        ? (event, id) => targetRef.current?.(event, id) ?? false
        : undefined,
      refetch: () => refetchRef.current(),
      onStatus: setStatus,
    })
  }, [transport, entityId, tenant])

  return status
}
