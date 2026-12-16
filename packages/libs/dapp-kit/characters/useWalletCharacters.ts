import { normalizeSuiAddress } from '@mysten/sui/utils'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { CharacterSummary } from '../entity/types'
import { useSmartObject } from '../entity/useSmartObject'
import { fetchWalletCharacters } from './characters'

const CHARACTERS_STALE_TIME_MS = 5 * 60 * 1000

/**
 * Hook for a wallet's characters, oldest first, read from the chain (see
 * {@link fetchWalletCharacters}) and cached per tenant for five minutes.
 *
 * @category Hooks - Characters
 * @param walletAddress - The wallet; null or undefined skips the fetch
 * @param options.enabled - False skips the fetch. Default true.
 * @returns The React Query result; `data` is the wallet's characters
 */
export function useWalletCharacters(
  walletAddress: string | null | undefined,
  options: { enabled?: boolean } = {},
): UseQueryResult<CharacterSummary[], Error> {
  const { tenant } = useSmartObject()
  const wallet = walletAddress ? normalizeSuiAddress(walletAddress) : null
  return useQuery({
    queryKey: ['walletCharacters', tenant, wallet],
    queryFn: () => fetchWalletCharacters(wallet ?? '', tenant || undefined),
    staleTime: CHARACTERS_STALE_TIME_MS,
    enabled: (options.enabled ?? true) && !!wallet,
  })
}
