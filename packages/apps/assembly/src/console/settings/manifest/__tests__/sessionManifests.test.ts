import { describe, expect, it } from 'vitest'

import {
  getManifestSnapshot,
  manifestScope,
  manifestsFor,
  resetManifests,
  scopeManifests,
} from '../sessionManifests'

describe('session manifests by scope', () => {
  it('shows nothing of the previous wallet before the store is rescoped', () => {
    const walletA = manifestScope('0xa', 'stillness')
    const walletB = manifestScope('0xb', 'stillness')
    scopeManifests(walletA)
    resetManifests()
    // Rescoping happens in an effect; the first render for B still reads A's store
    const stale = getManifestSnapshot()
    expect(stale.scope).toBe(walletA)
    expect(manifestsFor(stale, walletB)).toEqual([])
    expect(manifestsFor(stale, walletA)).toBe(stale.manifests)
    scopeManifests(walletB)
    expect(getManifestSnapshot().scope).toBe(walletB)
  })

  it('keys a wallet to its tenant, and nothing without a wallet', () => {
    expect(manifestScope('0xa', 'utopia')).not.toBe(
      manifestScope('0xa', 'stillness'),
    )
    expect(manifestScope(null, 'utopia')).toBeNull()
  })
})
