import type { EntityMetadata } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'

import {
  checkDetails,
  detailsChanged,
  detailsDraft,
  editableDetails,
  isStaleRefetch,
  NO_DETAILS,
  rebaseDraft,
  URL_ERROR,
  withDetails,
} from '../details'

const metadata: EntityMetadata = {
  name: 'Halcyon Anchor',
  description: 'Forward refuelling post',
  url: 'https://kestrel.example/halcyon',
}

describe('editableDetails', () => {
  it('gives the shell the saved details', () => {
    expect(editableDetails(metadata, 'shell', false)).toBe(metadata)
  })

  it('gives controllers nothing to edit: the chain wants the owner cap', () => {
    expect(editableDetails(metadata, 'controller', false)).toBeNull()
    expect(editableDetails(null, 'controller', true)).toBeNull()
  })

  it('gives visitors nothing to edit, flag or not', () => {
    expect(editableDetails(metadata, 'visitor', true)).toBeNull()
  })

  it('has nothing to edit without a Metadata component', () => {
    expect(editableDetails(null, 'shell', false)).toBeNull()
  })

  it('starts from empty details without a Metadata component when the flag is on', () => {
    expect(editableDetails(null, 'shell', true)).toEqual(NO_DETAILS)
  })
})

describe('detailsDraft', () => {
  it('starts from the saved details', () => {
    expect(detailsDraft(metadata)).toEqual(metadata)
  })
})

describe('detailsChanged', () => {
  it('is false for the saved details', () => {
    expect(detailsChanged(detailsDraft(metadata), metadata)).toBe(false)
  })

  it('ignores surrounding whitespace', () => {
    expect(
      detailsChanged({ ...metadata, name: '  Halcyon Anchor ' }, metadata),
    ).toBe(false)
  })

  it('sees a change to any field', () => {
    expect(detailsChanged({ ...metadata, name: 'Halcyon' }, metadata)).toBe(
      true,
    )
    expect(detailsChanged({ ...metadata, description: '' }, metadata)).toBe(
      true,
    )
    expect(detailsChanged({ ...metadata, url: '' }, metadata)).toBe(true)
  })
})

describe('isStaleRefetch', () => {
  const second = { ...metadata, name: 'Halcyon Second' }

  it('is true while the refetch still shows details our saves replaced', () => {
    expect(isStaleRefetch([metadata], { ...metadata })).toBe(true)
    expect(
      isStaleRefetch([metadata], { ...metadata, name: `  ${metadata.name} ` }),
    ).toBe(true)
  })

  it('covers every save waiting to be indexed, not just the last', () => {
    // Saved A→B then B→C before the indexer showed B: both A and B are old
    expect(isStaleRefetch([metadata, second], second)).toBe(true)
    expect(isStaleRefetch([metadata, second], metadata)).toBe(true)
  })

  it('is false once the details differ from all of them', () => {
    expect(
      isStaleRefetch([metadata, second], { ...metadata, name: 'Halcyon' }),
    ).toBe(false)
  })

  it('is false when there is no save to wait for', () => {
    expect(isStaleRefetch([], metadata)).toBe(false)
  })
})

describe('withDetails', () => {
  it('adds details not in the list yet', () => {
    const second = { ...metadata, name: 'Halcyon Second' }
    expect(withDetails([metadata], second)).toEqual([metadata, second])
  })

  it('returns the same list when the details are already in it', () => {
    const list = [metadata]
    expect(withDetails(list, { ...metadata, url: ` ${metadata.url}` })).toBe(
      list,
    )
  })
})

describe('rebaseDraft', () => {
  const saved = { ...metadata, description: 'Closed for repairs' }

  it('takes the new value for a field the viewer has not touched', () => {
    const draft = { ...metadata, name: 'Halcyon' }
    expect(rebaseDraft(draft, metadata, saved)).toEqual({
      draft: { ...draft, description: 'Closed for repairs' },
      conflict: false,
    })
  })

  it('keeps an edited field and flags that saving overwrites the newer save', () => {
    const draft = { ...metadata, description: 'Open all hours' }
    expect(rebaseDraft(draft, metadata, saved)).toEqual({
      draft,
      conflict: true,
    })
  })

  it('sees no conflict when the new save matches the edit', () => {
    const draft = { ...metadata, description: 'Closed for repairs' }
    expect(rebaseDraft(draft, metadata, saved).conflict).toBe(false)
  })
})

describe('checkDetails', () => {
  it('trims every field', () => {
    expect(
      checkDetails({
        name: ' Halcyon ',
        description: ' A post\n',
        url: ' https://kestrel.example ',
      }),
    ).toEqual({
      ok: true,
      details: {
        name: 'Halcyon',
        description: 'A post',
        url: 'https://kestrel.example',
      },
    })
  })

  it('allows an empty URL, which clears the dapp', () => {
    expect(checkDetails({ ...metadata, url: '  ' })).toEqual({
      ok: true,
      details: { ...metadata, url: '' },
    })
  })

  it('saves a URL typed without a scheme as https', () => {
    expect(
      checkDetails({ ...metadata, url: 'kestrel.example/halcyon' }),
    ).toEqual({
      ok: true,
      details: { ...metadata, url: 'https://kestrel.example/halcyon' },
    })
  })

  it('refuses a URL the Dapp tab would not load', () => {
    for (const url of [
      'http://kestrel.example',
      'javascript:alert(1)',
      'not a url',
    ]) {
      expect(checkDetails({ ...metadata, url })).toEqual({
        ok: false,
        error: URL_ERROR,
      })
    }
  })
})
