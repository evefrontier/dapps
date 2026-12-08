import { ENTITY_MANIFEST_QUERY_KEY } from '@evefrontier/dapp-kit'
import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import { refreshManifests } from '../useSponsoredAction'

const ATTACHED = [ENTITY_MANIFEST_QUERY_KEY, '0xattached']
const OWNED = [ENTITY_MANIFEST_QUERY_KEY, 'owned', '0xwallet', 'stillness']
const MEMBER = [ENTITY_MANIFEST_QUERY_KEY, 'member', ['0xchar'], 'stillness']

function seeded() {
  const queryClient = new QueryClient()
  for (const key of [ATTACHED, OWNED, MEMBER]) {
    queryClient.setQueryData(key, [])
  }
  const invalidated = (key: unknown[]) =>
    queryClient.getQueryState(key)?.isInvalidated ?? false
  return { queryClient, invalidated }
}

describe('refreshManifests', () => {
  it('refreshes only the attached manifest after an ordinary action', async () => {
    const { queryClient, invalidated } = seeded()
    await refreshManifests({ queryClient, manifestId: '0xattached' })
    expect(invalidated(ATTACHED)).toBe(true)
    expect(invalidated(OWNED)).toBe(false)
    expect(invalidated(MEMBER)).toBe(false)
  })

  it('refreshes nothing without an attached manifest', async () => {
    const { queryClient, invalidated } = seeded()
    await refreshManifests({ queryClient, manifestId: null })
    expect([ATTACHED, OWNED, MEMBER].some(invalidated)).toBe(false)
  })

  it('also refreshes the wallet’s manifests once they changed', async () => {
    const { queryClient, invalidated } = seeded()
    await refreshManifests({
      queryClient,
      manifestId: '0xattached',
      manifestsChanged: true,
    })
    expect([ATTACHED, OWNED, MEMBER].every(invalidated)).toBe(true)
  })

  it('does not wait for the wallet’s manifests to be read again', async () => {
    const { queryClient } = seeded()
    let release = () => {}
    const slow = new Promise<void>((resolve) => {
      release = resolve
    })
    const spy = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockImplementation(({ queryKey } = {}) =>
        queryKey?.[1] === '0xattached' ? Promise.resolve() : slow,
      )
    await refreshManifests({
      queryClient,
      manifestId: '0xattached',
      manifestsChanged: true,
    })
    expect(spy).toHaveBeenCalledTimes(3)
    release()
  })

  it('lets settle replace the attached manifest’s refresh', async () => {
    const { queryClient, invalidated } = seeded()
    const settle = vi.fn(async () => {})
    await refreshManifests({ queryClient, manifestId: '0xattached', settle })
    expect(settle).toHaveBeenCalledOnce()
    expect(invalidated(ATTACHED)).toBe(false)
  })
})
