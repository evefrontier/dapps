import {
  ENTITY_MANIFEST_QUERY_KEY,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'

/**
 * The manifest reads to refresh after a console action. A manifest is
 * shared, so an edit to its list doesn't change the entity's version: the
 * attached one is read again (or `settle` waits for the edit to show), and
 * the returned promise waits for that. The wallet's own manifests are slow
 * to read (the listed ones page every `CharactersAdded` event) and nothing
 * in the console waits on them, so with `manifestsChanged` they refresh in
 * the background; without it they are left alone.
 */
export function refreshManifests({
  queryClient,
  manifestId,
  settle,
  manifestsChanged = false,
}: {
  queryClient: QueryClient
  manifestId: string | null
  settle?: () => Promise<void>
  manifestsChanged?: boolean
}): Promise<unknown> {
  if (manifestsChanged) {
    for (const kind of ['owned', 'member']) {
      void queryClient.invalidateQueries({
        queryKey: [ENTITY_MANIFEST_QUERY_KEY, kind],
      })
    }
  }
  if (settle) return settle()
  if (!manifestId) return Promise.resolve()
  return queryClient.invalidateQueries({
    queryKey: [ENTITY_MANIFEST_QUERY_KEY, manifestId],
  })
}

/**
 * {@link refreshManifests} for the selected entity's attached manifest, as a
 * `refresh` for `useSponsoredAction`'s `run`.
 *
 * @returns `refreshAfter(options)`: the refresh to pass, with `settle` and
 *   `manifestsChanged` as {@link refreshManifests} takes them
 */
export function useRefreshManifests(): (options?: {
  settle?: () => Promise<void>
  manifestsChanged?: boolean
}) => () => Promise<unknown> {
  const { entity } = useSmartObject()
  const queryClient = useQueryClient()
  const manifestId = entity?.manifestId ?? null
  return (options = {}) =>
    () =>
      refreshManifests({ queryClient, manifestId, ...options })
}
