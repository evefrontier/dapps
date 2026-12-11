import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { withoutReplacedCharacters } from '../access/role'
import type { CharacterSummary } from '../entity/types'
import { useSmartObject } from '../entity/useSmartObject'
import { matchCharacters, searchIndexedCharacters } from './characters'
import { useCharacterDirectory } from './useCharacterDirectory'

const INDEXER_DEBOUNCE_MS = 500
const INDEXER_STALE_TIME_MS = 60 * 1000
/** One empty list, so callers memoizing on `results` see no change */
const NO_RESULTS: CharacterSummary[] = []

/** Matches {@link searchIndexedCharacters}: an address is not searched. */
function isSearchable(search: string): boolean {
  return !!search && !search.toLowerCase().startsWith('0x')
}

/**
 * The result of an indexer search for `query`: nothing for an address or empty
 * query, and loading only while an enabled search waits for its first results.
 *
 * @internal
 */
export function indexedSearchState(
  query: string,
  enabled: boolean,
  indexed: { data: CharacterSummary[] | undefined; error: Error | null },
): { results: CharacterSummary[]; isLoading: boolean; error: Error | null } {
  if (!isSearchable(query.trim())) {
    return { results: NO_RESULTS, isLoading: false, error: null }
  }
  return {
    results: indexed.data ?? NO_RESULTS,
    isLoading: enabled && indexed.data === undefined && !indexed.error,
    error: indexed.error,
  }
}

/** `value`, once it has stopped changing for `delayMs`. */
function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

/**
 * Hook for searching characters by name.
 *
 * With `source: 'events'` (the default) the whole character directory is
 * fetched once the query has text, and searched client-side (see {@link searchCharacters}); the
 * query is deferred so typing stays responsive over a large list. With
 * `source: 'indexer'` each query, debounced, is sent to the Fenris private
 * indexer (see {@link searchIndexedCharacters}) and the directory is never
 * fetched.
 *
 * @category Hooks - Characters
 * @param query - Search text
 * @param options.enabled - False skips fetching. Default true.
 * @param options.limit - Maximum number of results. Default 20.
 * @param options.source - Where to search: `'events'` or `'indexer'`.
 *   Default `'events'`.
 * @returns
 *   - `results` - Matching characters; prefix name matches first for
 *     `'events'`, the indexer's order for `'indexer'`
 *   - `isLoading` - True while the character list is first being fetched
 *     (`'events'`), or before the first indexer results arrive (`'indexer'`);
 *     later queries keep the previous results until theirs arrive
 *   - `error` - The fetch error, or null. An indexer request is not retried.
 */
export function useCharacterSearch(
  query: string,
  options: {
    enabled?: boolean
    limit?: number
    source?: 'events' | 'indexer'
  } = {},
): {
  results: CharacterSummary[]
  isLoading: boolean
  error: Error | null
} {
  const { limit, source = 'events', enabled = true } = options
  const { tenant } = useSmartObject()

  // The directory is every character: fetched only once there is a query
  const directory = useCharacterDirectory({
    enabled: enabled && source === 'events' && !!query.trim(),
  })
  const deferredQuery = useDeferredValue(query)
  // The directory can be cached by another caller even in indexer mode, so it
  // is used only for `'events'`, and filtered once per load, not per query
  const current = useMemo(
    () =>
      source === 'events' && directory.data
        ? withoutReplacedCharacters(directory.data, directory.data)
        : undefined,
    [source, directory.data],
  )
  const directoryResults = useMemo(
    () => (current ? matchCharacters(current, deferredQuery, limit) : []),
    [current, deferredQuery, limit],
  )

  const search = useDebouncedValue(query.trim(), INDEXER_DEBOUNCE_MS)
  const indexed = useQuery({
    queryKey: ['characterSearch', tenant, search, limit],
    queryFn: ({ signal }) =>
      searchIndexedCharacters(search, {
        tenant: tenant || undefined,
        limit,
        signal,
      }),
    staleTime: INDEXER_STALE_TIME_MS,
    placeholderData: keepPreviousData,
    // Report a failure at once, so a caller can fall back to another source;
    // a tier whose indexer has no character search fails the same way each time
    retry: false,
    enabled: enabled && source === 'indexer' && isSearchable(search),
  })

  if (source === 'events') {
    return {
      results: directoryResults,
      isLoading: directory.isLoading,
      error: directory.error,
    }
  }
  // While a new query is in flight the last results stay up, so typing does
  // not flash a spinner; loading is only reported before the first results
  return indexedSearchState(query, enabled, indexed)
}
