import { describe, expect, it } from 'vitest'
import type { CharacterSummary } from '../../entity/types'
import { indexedSearchState } from '../useCharacterSearch'

const raudur: CharacterSummary = {
  characterId: '0xc1',
  keyId: '2112112313',
  name: 'Raudur',
  walletAddress: '0xw1',
}

describe('indexedSearchState', () => {
  it('is loading before the first results of an enabled search', () => {
    expect(
      indexedSearchState('rau', true, { data: undefined, error: null }),
    ).toEqual({ results: [], isLoading: true, error: null })
  })

  it('is not loading when the search is disabled', () => {
    expect(
      indexedSearchState('rau', false, { data: undefined, error: null }),
    ).toEqual({ results: [], isLoading: false, error: null })
  })

  it('returns the results once they arrive', () => {
    expect(
      indexedSearchState('rau', true, { data: [raudur], error: null }),
    ).toEqual({ results: [raudur], isLoading: false, error: null })
  })

  it('reports the error and stops loading', () => {
    const error = new Error('Unknown field "characters"')
    expect(indexedSearchState('rau', true, { data: undefined, error })).toEqual(
      { results: [], isLoading: false, error },
    )
  })

  it('returns nothing for an address or empty query', () => {
    const idle = { results: [], isLoading: false, error: null }
    expect(
      indexedSearchState('0xa1', true, { data: [raudur], error: null }),
    ).toEqual(idle)
    expect(
      indexedSearchState('  ', true, { data: [raudur], error: null }),
    ).toEqual(idle)
  })
})
