import {
  type CharacterSummary,
  isFullAddress,
  resolveIndexedCharacters,
  searchCharacters,
} from '@evefrontier/dapp-kit'

/** Shortest name the Add field searches for */
export const MIN_NAME_LENGTH = 2

/** Shortest name the Fenris private indexer matches; it returns nothing below */
const MIN_INDEXER_NAME_LENGTH = 3

/**
 * Where the Add field searches a query: names in the character directory
 * (`events`) or on the Fenris private indexer (`indexer`), and a full wallet
 * address among that wallet's characters on chain (`wallet`)
 */
export type AddSearchSource = 'events' | 'indexer' | 'wallet'

/**
 * True when the Add field looks the text up: a full wallet address, or a name
 * of at least {@link MIN_NAME_LENGTH} characters. A partial address (starting
 * with `0x`) is not searched; it is entered in full.
 *
 * @param query - The field's text, trimmed
 */
export function isLookupQuery(query: string): boolean {
  return (
    isFullAddress(query) ||
    (query.length >= MIN_NAME_LENGTH && !query.toLowerCase().startsWith('0x'))
  )
}

/**
 * Where the Add field searches: names go to the Fenris private indexer when
 * `sui-custom-indexer` is on, and to the character directory
 * otherwise, as does a name shorter than {@link MIN_INDEXER_NAME_LENGTH},
 * which the indexer matches to nothing. A full wallet is looked up on chain
 * either way.
 *
 * @param query - The field's text, trimmed
 * @param indexerOn - The flag is on
 */
export function addSearchSource(
  query: string,
  indexerOn: boolean,
): AddSearchSource {
  if (isFullAddress(query)) return 'wallet'
  return indexerOn && query.length >= MIN_INDEXER_NAME_LENGTH
    ? 'indexer'
    : 'events'
}

/** What {@link addSearchResults} reads */
export interface AddSearchInput {
  /** Where the search ran, from {@link addSearchSource} */
  source: AddSearchSource
  /**
   * The field's text, trimmed. Read only to search the directory when the
   * indexer fails, so a caller can leave it empty otherwise and memoize on it.
   */
  query: string
  /** The search hook's state for the field's text */
  search: {
    results: CharacterSummary[]
    isLoading: boolean
    error: Error | null
  }
  /** The character directory; undefined until it loads */
  directory: CharacterSummary[] | undefined
  /** The directory's load error, if any */
  directoryError: Error | null
  /** Most results to show */
  limit: number
}

/**
 * The Add field's search results and status.
 *
 * Directory and wallet results are shown as the search gives them. Indexer results are
 * checked against the directory once it has loaded (see
 * {@link resolveIndexedCharacters}), so a name an older character still has
 * does not show when a newer character on that wallet replaces it. When the
 * indexer fails (unreachable, or a tier whose indexer has no character
 * search), the name is searched in the directory instead.
 *
 * @returns The characters to list, and whether they are still loading or the
 *   search failed
 */
export function addSearchResults({
  source,
  query,
  search,
  directory,
  directoryError,
  limit,
}: AddSearchInput): {
  results: CharacterSummary[]
  status: 'loading' | 'error' | 'ready'
} {
  if (source !== 'indexer') {
    return {
      results: search.results,
      status: search.isLoading ? 'loading' : search.error ? 'error' : 'ready',
    }
  }
  if (!search.error) {
    return {
      results: resolveIndexedCharacters(search.results, directory ?? []),
      status: search.isLoading ? 'loading' : 'ready',
    }
  }
  // The indexer failed: search the directory instead
  if (directory) {
    return {
      results: searchCharacters(directory, query, limit),
      status: 'ready',
    }
  }
  return { results: [], status: directoryError ? 'error' : 'loading' }
}
