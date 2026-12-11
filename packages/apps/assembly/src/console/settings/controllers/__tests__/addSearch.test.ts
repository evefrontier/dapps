import type { CharacterSummary } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'
import {
  type AddSearchInput,
  addSearchResults,
  addSearchSource,
  isLookupQuery,
} from '../addSearch'

const WALLET_A = `0x${'a1'.repeat(32)}`
const WALLET_B = `0x${'b2'.repeat(32)}`

const older: CharacterSummary = {
  characterId: `0x${'71'.repeat(32)}`,
  keyId: '2112000427',
  name: 'Raudur',
  walletAddress: WALLET_A,
}
const newer: CharacterSummary = {
  characterId: `0x${'72'.repeat(32)}`,
  keyId: '2112000437',
  name: 'Raudur',
  walletAddress: WALLET_A,
}
const other: CharacterSummary = {
  characterId: `0x${'73'.repeat(32)}`,
  keyId: '5',
  name: 'Rana',
  walletAddress: WALLET_B,
}
const directory = [older, other, newer]

const input = (overrides: Partial<AddSearchInput> = {}): AddSearchInput => ({
  source: 'events',
  query: 'ra',
  search: { results: [], isLoading: false, error: null },
  directory,
  directoryError: null,
  limit: 8,
  ...overrides,
})

describe('isLookupQuery', () => {
  it('looks up a full wallet or a name of two or more characters', () => {
    expect(isLookupQuery(WALLET_A)).toBe(true)
    expect(isLookupQuery('ra')).toBe(true)
    expect(isLookupQuery('r')).toBe(false)
    expect(isLookupQuery('')).toBe(false)
  })

  it('never looks up a partial address', () => {
    expect(isLookupQuery('0xa1a1')).toBe(false)
    expect(isLookupQuery('0Xa1a1')).toBe(false)
  })
})

describe('addSearchSource', () => {
  it('searches names in the directory with the flag off', () => {
    expect(addSearchSource('ra', false)).toBe('events')
  })

  it('searches names on the indexer with the flag on', () => {
    expect(addSearchSource('rau', true)).toBe('indexer')
  })

  it('searches names shorter than the indexer searches in the directory', () => {
    expect(addSearchSource('ra', true)).toBe('events')
  })

  it('always looks a full wallet up on chain', () => {
    expect(addSearchSource(WALLET_A, true)).toBe('wallet')
    expect(addSearchSource(WALLET_A, false)).toBe('wallet')
  })
})

describe('addSearchResults', () => {
  it('shows directory results as the search gives them', () => {
    expect(
      addSearchResults(
        input({ search: { results: [newer], isLoading: false, error: null } }),
      ),
    ).toEqual({ results: [newer], status: 'ready' })
  })

  it("shows a wallet's character as the lookup gives it", () => {
    expect(
      addSearchResults(
        input({
          source: 'wallet',
          search: { results: [newer], isLoading: false, error: null },
          directory: undefined,
        }),
      ),
    ).toEqual({ results: [newer], status: 'ready' })
  })

  it("reports the directory search's loading and error", () => {
    expect(
      addSearchResults(
        input({ search: { results: [], isLoading: true, error: null } }),
      ).status,
    ).toBe('loading')
    expect(
      addSearchResults(
        input({
          search: { results: [], isLoading: false, error: new Error('x') },
        }),
      ).status,
    ).toBe('error')
  })

  it('drops an indexer result that a newer character replaces', () => {
    expect(
      addSearchResults(
        input({
          source: 'indexer',
          search: {
            results: [{ ...older, keyId: '' }, other],
            isLoading: false,
            error: null,
          },
        }),
      ),
    ).toEqual({ results: [other], status: 'ready' })
  })

  it('shows indexer results before the directory loads', () => {
    expect(
      addSearchResults(
        input({
          source: 'indexer',
          directory: undefined,
          search: { results: [older], isLoading: false, error: null },
        }),
      ),
    ).toEqual({ results: [older], status: 'ready' })
  })

  it('falls back to the directory when the indexer fails', () => {
    expect(
      addSearchResults(
        input({
          source: 'indexer',
          search: {
            results: [],
            isLoading: false,
            error: new Error('Unknown field "characters"'),
          },
        }),
      ),
    ).toEqual({ results: [other, newer], status: 'ready' })
  })

  it('waits for the directory to fall back to it', () => {
    const failed: Partial<AddSearchInput> = {
      source: 'indexer',
      directory: undefined,
      search: { results: [], isLoading: false, error: new Error('x') },
    }
    expect(addSearchResults(input(failed)).status).toBe('loading')
    expect(
      addSearchResults(input({ ...failed, directoryError: new Error('y') })),
    ).toEqual({ results: [], status: 'error' })
  })

  it('caps fallback results', () => {
    expect(
      addSearchResults(
        input({
          source: 'indexer',
          limit: 1,
          search: { results: [], isLoading: false, error: new Error('x') },
        }),
      ).results,
    ).toHaveLength(1)
  })
})
