import type { EntityManifest } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'

import {
  getManifestSnapshot,
  manifestScope,
  manifestsFor,
  resetManifests,
  scopeManifests,
} from '../../../functions/manifests'
import { deriveManifests, fromChain } from '../useManifests'

const SHELL = `0x${'1'.repeat(64)}`
const OLDER = `0x${'2'.repeat(64)}`
const OTHER = `0x${'3'.repeat(64)}`

const manifest = (characters: string[]): EntityManifest => ({
  id: '0xmanifest',
  name: 'Kestrel',
  characters,
  rosterVersion: 1,
})

describe('fromChain', () => {
  it('counts the shell on top of the manifest controllers', () => {
    expect(fromChain(manifest([OTHER, OLDER]), SHELL).controllers).toBe(3)
  })

  it('counts an empty manifest as the shell alone', () => {
    expect(fromChain(manifest([]), SHELL).controllers).toBe(1)
  })

  it('does not count the shell twice when it is on the manifest', () => {
    expect(fromChain(manifest([SHELL, OTHER]), SHELL).controllers).toBe(2)
  })

  it('counts the wallet’s other characters as ordinary controllers', () => {
    // OLDER is the same wallet's character, but not this Assembly's shell
    expect(fromChain(manifest([OLDER, OTHER]), SHELL).controllers).toBe(3)
  })

  it('does not know the count until the shell is known', () => {
    expect(fromChain(manifest([OTHER]), null).controllers).toBeNull()
  })
})

describe('deriveManifests', () => {
  const authoredManifest: EntityManifest = {
    id: '0xa',
    name: 'Mine',
    characters: [],
    rosterVersion: 0,
  }
  const listedManifest: EntityManifest = {
    id: '0xb',
    name: 'Tribe',
    characters: [SHELL],
    rosterVersion: 0,
  }
  const done = (data: EntityManifest[]) => ({
    data,
    pending: false,
    failed: false,
  })
  const base = {
    enabled: true,
    authored: done([authoredManifest]),
    listed: done([listedManifest]),
    characterIds: [SHELL],
    shellId: SHELL,
    charactersFailed: false,
    session: [],
    manifestId: null,
    attachedData: undefined,
  }

  it('keeps loading until the directory gives the wallet’s characters', () => {
    const state = deriveManifests({
      ...base,
      characterIds: undefined,
      listed: { data: undefined, pending: true, failed: false },
    })
    expect(state.owned).toBeNull()
  })

  it('does not wait on a listing that can never run', () => {
    const state = deriveManifests({
      ...base,
      characterIds: [],
      listed: { data: undefined, pending: true, failed: false },
    })
    expect(state.owned?.map((m) => m.id)).toEqual(['0xa'])
  })

  it('stops loading and reports an error when the directory failed', () => {
    const state = deriveManifests({
      ...base,
      characterIds: undefined,
      charactersFailed: true,
      listed: { data: undefined, pending: true, failed: false },
    })
    expect(state.owned?.map((m) => m.id)).toEqual(['0xa'])
    expect(state.ownedError).toBe(true)
  })

  it('marks the manifests the wallet is only listed on', () => {
    const state = deriveManifests(base)
    expect(state.owned?.map((m) => [m.id, !!m.listedOnly])).toEqual([
      ['0xa', false],
      ['0xb', true],
    ])
  })

  it('does not mark a manifest the wallet authors and is listed on', () => {
    const both = { ...authoredManifest, characters: [SHELL] }
    const state = deriveManifests({
      ...base,
      authored: done([both]),
      listed: done([both]),
    })
    expect(state.owned?.[0]?.listedOnly).toBeFalsy()
  })

  it('lets the author edit the attached manifest', () => {
    expect(
      deriveManifests({ ...base, manifestId: '0xa' }).attachedEditable,
    ).toBe(true)
  })

  it('does not let a shell only listed on it edit it', () => {
    expect(
      deriveManifests({ ...base, manifestId: '0xb' }).attachedEditable,
    ).toBe(false)
  })

  it('lets the shell edit a manifest it created this session', () => {
    expect(
      deriveManifests({
        ...base,
        authored: done([]),
        session: [{ id: '0xc', name: 'New', controllers: 0 }],
        manifestId: '0xc',
      }).attachedEditable,
    ).toBe(true)
  })

  it('does not know whether the shell edits it until its caps load', () => {
    expect(
      deriveManifests({
        ...base,
        authored: { data: undefined, pending: true, failed: false },
        manifestId: '0xb',
      }).attachedEditable,
    ).toBeNull()
  })

  it('is never editable for anyone but the shell', () => {
    expect(
      deriveManifests({ ...base, enabled: false, manifestId: '0xa' })
        .attachedEditable,
    ).toBeNull()
  })
})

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
