import {
  type CharacterSummary,
  isFullAddress,
  searchCharacters,
} from '@evefrontier/dapp-kit'

/** Shortest name the Add field searches the character directory for */
const MIN_NAME_LENGTH = 2

/** Shortest name the Fenris private indexer searches for; it refuses shorter ones */
const MIN_INDEXER_NAME_LENGTH = 3

/**
 * Where the Add field searches a query: names in the character directory
 * (`events`) or on the Fenris private indexer (`indexer`), and a full wallet
 * address among that wallet's characters on chain (`wallet`)
 */
export type AddSearchSource = 'events' | 'indexer' | 'wallet'

/**
 * True when the Add field looks the text up: a full wallet address, or a name
 * of at least {@link MIN_NAME_LENGTH} characters, or
 * {@link MIN_INDEXER_NAME_LENGTH} on the indexer. A partial address (starting
 * with `0x`) is not searched; it is entered in full.
 *
 * @param query - The field's text, trimmed
 * @param indexerOn - The flag is on
 */
export function isLookupQuery(query: string, indexerOn: boolean): boolean {
  const minLength = indexerOn ? MIN_INDEXER_NAME_LENGTH : MIN_NAME_LENGTH
  return (
    isFullAddress(query) ||
    (query.length >= minLength && !query.toLowerCase().startsWith('0x'))
  )
}

/**
 * Where the Add field searches: names go to the Fenris private indexer when
 * `sui-custom-indexer` is on, and to the character directory otherwise. A full
 * wallet is looked up on chain either way.
 *
 * @param query - The field's text, trimmed
 * @param indexerOn - The flag is on
 */
export function addSearchSource(
  query: string,
  indexerOn: boolean,
): AddSearchSource {
  if (isFullAddress(query)) return 'wallet'
  return indexerOn ? 'indexer' : 'events'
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
  /** The character directory, needed once the indexer fails; undefined until it loads */
  directory: CharacterSummary[] | undefined
  /** The directory's load error, if any */
  directoryError: Error | null
  /** Most results to show */
  limit: number
}

/**
 * The Add field's search results and status.
 *
 * Results are shown as the search gives them. When the indexer fails, the name
 * is searched in the directory instead.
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
  if (source !== 'indexer' || !search.error) {
    return {
      results: search.results,
      status: search.isLoading ? 'loading' : search.error ? 'error' : 'ready',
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
