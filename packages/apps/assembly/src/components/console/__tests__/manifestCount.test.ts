import type { EntityManifest } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'

import { fromChain } from '../useManifests'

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
