import { describe, expect, it } from 'vitest'

import { consoleNote, consoleTabs, roleChip } from '../consoleFrame'

describe('consoleTabs', () => {
  const base = {
    hasDapp: false,
    forceDapp: false,
    hasInventory: false,
    writer: false,
  }

  it('leaves out Dapp when there is no URL and it is not forced', () => {
    expect(consoleTabs(base)).toEqual(['overview'])
  })

  it('puts Dapp first when forced, even with no URL', () => {
    expect(consoleTabs({ ...base, forceDapp: true })).toEqual([
      'dapp',
      'overview',
    ])
  })

  it('shows Dapp for a URL whether forced or not', () => {
    expect(consoleTabs({ ...base, hasDapp: true })).toEqual([
      'dapp',
      'overview',
    ])
    expect(consoleTabs({ ...base, hasDapp: true, forceDapp: true })).toEqual([
      'dapp',
      'overview',
    ])
  })

  it('adds Airlock for an inventory and Settings for a writer', () => {
    expect(
      consoleTabs({ ...base, hasDapp: true, hasInventory: true, writer: true }),
    ).toEqual(['dapp', 'overview', 'airlock', 'settings'])
  })
})

describe('roleChip', () => {
  it('says when access could not be checked, instead of loading for ever', () => {
    expect(
      roleChip({
        role: 'visitor',
        preview: false,
        failed: true,
        connected: true,
      }),
    ).toEqual({ role: 'visitor', label: "Couldn't check access" })
    // A preview shows the forced role regardless
    expect(
      roleChip({ role: 'shell', preview: true, failed: true, connected: true })
        ?.label,
    ).toBe('shell · preview')
  })

  it('labels the role, a visitor and a preview', () => {
    expect(
      roleChip({ role: 'shell', preview: false, connected: true }),
    ).toEqual({
      role: 'shell',
      label: 'shell',
    })
    expect(
      roleChip({ role: 'visitor', preview: false, connected: true })?.label,
    ).toBe('Visitor · read only')
    expect(
      roleChip({ role: 'controller', preview: true, connected: false })?.label,
    ).toBe('controller · preview')
    expect(
      roleChip({ role: 'visitor', preview: false, connected: false }),
    ).toBeNull()
  })
})

describe('roleChip while loading', () => {
  it('stays neutral while the role loads, unless a preview is forced', () => {
    expect(
      roleChip({
        role: 'visitor',
        preview: false,
        loading: true,
        connected: true,
      }),
    ).toEqual({ role: '', label: 'Checking access…' })
    expect(
      roleChip({ role: 'shell', preview: true, loading: true, connected: true })
        ?.label,
    ).toBe('shell · preview')
  })
})

describe('consoleNote', () => {
  it('says why there is nothing to show', () => {
    expect(consoleNote({ loading: true, error: null })).toBe(
      'Reading the Assembly…',
    )
    expect(consoleNote({ loading: false, error: 'boom' })).toBe(
      'Could not read the Assembly: boom',
    )
    expect(consoleNote({ loading: false, error: null })).toMatch(/^No Assembly/)
  })
})
