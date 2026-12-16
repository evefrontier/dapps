import { normalizeSuiAddress } from '@mysten/sui/utils'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { CharacterSummary } from '../entity/types'
import { fetchCharactersById } from './characters'

const CHARACTERS_STALE_TIME_MS = 5 * 60 * 1000

/**
 * Hook for a few characters read by object id (see
 * {@link fetchCharactersById}), deleted ones included with their in-game id
 * only. Names change rarely, so the result is kept for five minutes.
 *
 * @category Hooks - Characters
 * @param ids - Character object ids; null or undefined skips the fetch
 * @param options.enabled - False skips the fetch. Default true.
 * @returns The React Query result; `data` is the characters found
 */
export function useCharactersById(
  ids: string[] | null | undefined,
  options: { enabled?: boolean } = {},
): UseQueryResult<CharacterSummary[], Error> {
  const key = ids
    ? [...new Set(ids.map((id) => normalizeSuiAddress(id)))].sort()
    : null
  return useQuery({
    queryKey: ['charactersById', key],
    queryFn: () => fetchCharactersById(key ?? [], { withDeleted: true }),
    staleTime: CHARACTERS_STALE_TIME_MS,
    enabled: (options.enabled ?? true) && !!key,
  })
}
