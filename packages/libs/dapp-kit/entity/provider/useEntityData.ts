import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useRef,
  useState,
} from 'react'
import { createLogger } from '../../core/logger'
import { getObjectLatestVersion } from '../../graphql/client'
import { fetchEntity, fetchEntityOwner, isEntity, parseEntity } from '../entity'
import { getObjectId } from '../mapping'
import type { FetchObjectDataInput } from '../smartObject'
import type { EntityData, EntityOwner } from '../types'

const log = createLogger()

/** Resolves the Sui object ID for a complete input (see isCompleteInput). */
async function resolveObjectId(input: FetchObjectDataInput): Promise<string> {
  if (!('itemId' in input)) {
    log.info('[DappKit] SmartObjectProvider: Fetching entity:', {
      objectId: input.objectId,
    })
    return input.objectId
  }

  const objectId = await getObjectId(input.itemId, input.selectedTenant)
  log.info('[DappKit] SmartObjectProvider: Fetching entity:', {
    itemId: input.itemId,
    selectedTenant: input.selectedTenant,
    objectId,
  })
  return objectId
}

function isCompleteInput(input: FetchObjectDataInput): boolean {
  return 'itemId' in input
    ? !!input.itemId && !!input.selectedTenant
    : !!input.objectId
}

/** How a refetch that is not the initial fetch behaves. */
export interface RefetchOptions {
  /**
   * Fetch the entity even when its latest version looks unchanged, e.g. after
   * an event about it. Everything else stays as for a poll: a fetch already
   * running is left to finish, a transient miss keeps the last good entity,
   * and loading is not shown.
   */
  skipVersionCheck?: boolean
}

/**
 * Holds the selected world entity, its owner, and loading/error state, and
 * fetches them. Refetches first compare the object's latest version and skip
 * the full fetch when it hasn't changed.
 */
export function useEntityData(): {
  entity: EntityData | null
  entityOwner: EntityOwner | null
  loading: boolean
  setLoading: Dispatch<SetStateAction<boolean>>
  error: string | null
  fetchObjectData: (
    input: FetchObjectDataInput,
    isInitialFetch?: boolean,
    options?: RefetchOptions,
  ) => Promise<void>
  /** Forgets the last fetched version and owner, e.g. when the selection changes. */
  resetTracking: () => void
} {
  const [entity, setEntity] = useState<EntityData | null>(null)
  const [entityOwner, setEntityOwner] = useState<EntityOwner | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const lastVersionRef = useRef<number | null>(null)
  const lastAccessCapIdRef = useRef<string | null | undefined>(undefined)
  const lastOwnerRef = useRef<EntityOwner | null>(null)
  // Bumped per fetch and on reset; a fetch only commits while it is the latest
  const requestIdRef = useRef(0)
  const inFlightRef = useRef(false)

  const fetchObjectData = useCallback(
    async (
      input: FetchObjectDataInput,
      isInitialFetch = false,
      { skipVersionCheck = false }: RefetchOptions = {},
    ) => {
      if (!isCompleteInput(input)) return
      // Let a slow fetch finish rather than superseding it with the next poll
      if (!isInitialFetch && inFlightRef.current) return

      const requestId = ++requestIdRef.current
      const isStale = () => requestId !== requestIdRef.current
      inFlightRef.current = true

      if (isInitialFetch) {
        setLoading(true)
        setError(null)
      }

      try {
        const objectId = await resolveObjectId(input)

        // Only refetch everything if the object changed (optimization for polling)
        if (
          !isInitialFetch &&
          !skipVersionCheck &&
          lastVersionRef.current !== null
        ) {
          const latest = await getObjectLatestVersion(objectId)
          const version = latest.data?.latestVersion.nodes[0]?.version
          if (version === lastVersionRef.current) return
        }

        const raw = await fetchEntity(objectId)
        if (isStale()) return
        if (!raw || !isEntity(raw)) {
          // Keep the last good entity through a transient miss while polling
          // (e.g. the indexer lagging); retry on the next tick
          if (!isInitialFetch && lastVersionRef.current !== null) {
            log.warn('[DappKit] SmartObjectProvider: Entity missing on poll')
            return
          }
          log.warn('[DappKit] SmartObjectProvider: Object is not an entity')
          setEntity(null)
          setEntityOwner(null)
          setError('Object not found or not an entity')
          lastVersionRef.current = null
          return
        }

        const parsed = parseEntity(raw)

        // Re-check the cap holder when the entity changes; the Character is
        // refetched only when the holder differs. TODO: a cap move alone isn't
        // seen, as it doesn't change the entity's version
        const previousOwner =
          parsed.accessCapId === lastAccessCapIdRef.current
            ? lastOwnerRef.current
            : null
        const owner = parsed.accessCapId
          ? await fetchEntityOwner(parsed.accessCapId, previousOwner)
          : null
        if (isStale()) return

        log.info('[DappKit] SmartObjectProvider: Entity data updated', parsed)
        setEntity(parsed)
        setEntityOwner(owner)
        setError(null)
        // Recorded only once the owner resolved, so a failed lookup is retried
        lastVersionRef.current = parsed.version
        lastAccessCapIdRef.current = parsed.accessCapId
        lastOwnerRef.current = owner
      } catch (err: unknown) {
        if (isStale()) return
        log.error('[DappKit] SmartObjectProvider: Query error:', err)
        setError(err instanceof Error ? err.message : 'Failed to fetch entity')
      } finally {
        if (!isStale()) {
          inFlightRef.current = false
          if (isInitialFetch) {
            setLoading(false)
          }
        }
      }
    },
    [],
  )

  const resetTracking = useCallback(() => {
    requestIdRef.current++
    inFlightRef.current = false
    lastVersionRef.current = null
    lastAccessCapIdRef.current = undefined
    lastOwnerRef.current = null
  }, [])

  return {
    entity,
    entityOwner,
    loading,
    setLoading,
    error,
    fetchObjectData,
    resetTracking,
  }
}
