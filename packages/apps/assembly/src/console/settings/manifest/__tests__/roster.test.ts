import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@evefrontier/dapp-kit', () => ({
  manifestQueryKeys: {
    byId: (manifestId: string) => ['entityManifest', manifestId],
  },
}))

import { waitForCachedRoster, waitForRoster } from '../roster'

const MANIFEST = `0x${'ab'.repeat(32)}`

afterEach(() => vi.useRealTimers())

describe('waitForRoster', () => {
  const roster = (characters: string[]) => ({
    id: MANIFEST,
    name: 'Kestrel',
    characters,
    rosterVersion: 0,
  })

  it('returns as soon as the character shows, ignoring case', async () => {
    const read = vi.fn().mockResolvedValue(roster(['0xC1']))
    const manifest = await waitForRoster({
      manifestId: MANIFEST,
      characterId: '0xc1',
      present: true,
      read,
    })
    expect(manifest?.characters).toEqual(['0xC1'])
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('reads again while the indexer still shows the old list', async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(roster([]))
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(roster(['0xc1']))
    const manifest = await waitForRoster({
      manifestId: MANIFEST,
      characterId: '0xc1',
      present: true,
      read,
      delayMs: 0,
    })
    expect(manifest?.characters).toEqual(['0xc1'])
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('waits for a removed character to go', async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(roster(['0xc1']))
      .mockResolvedValueOnce(roster([]))
    const manifest = await waitForRoster({
      manifestId: MANIFEST,
      characterId: '0xc1',
      present: false,
      read,
      delayMs: 0,
    })
    expect(manifest?.characters).toEqual([])
  })

  it('gives up with null when the change never shows', async () => {
    const read = vi.fn().mockResolvedValue(roster([]))
    await expect(
      waitForRoster({
        manifestId: MANIFEST,
        characterId: '0xc1',
        present: true,
        read,
        attempts: 3,
        delayMs: 0,
      }),
    ).resolves.toBeNull()
    expect(read).toHaveBeenCalledTimes(3)
  })
})

describe('waitForCachedRoster', () => {
  const roster = (characters: string[]) => ({
    id: MANIFEST,
    name: 'Kestrel',
    characters,
    rosterVersion: 0,
  })
  const wait = (
    queryClient: QueryClient,
    present: boolean,
    timeoutMs = 5_000,
  ) =>
    waitForCachedRoster({
      queryClient,
      manifestId: MANIFEST,
      characterId: '0xC1',
      present,
      timeoutMs,
    })

  it('resolves when the cache gets the character, as an event would put it', async () => {
    vi.useFakeTimers()
    const queryClient = new QueryClient()
    queryClient.setQueryData(['entityManifest', MANIFEST], roster([]))
    const result = wait(queryClient, true)
    queryClient.setQueryData(['entityManifest', MANIFEST], roster(['0xc1']))
    await expect(result).resolves.toBe(true)
  })

  it('resolves at once when the cache already shows it', async () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(['entityManifest', MANIFEST], roster([]))
    await expect(wait(queryClient, false)).resolves.toBe(true)
  })

  it('gives up with false when the cache never shows it', async () => {
    vi.useFakeTimers()
    const queryClient = new QueryClient()
    queryClient.setQueryData(['entityManifest', MANIFEST], roster([]))
    const result = wait(queryClient, true, 5_000)
    await vi.advanceTimersByTimeAsync(5_000)
    await expect(result).resolves.toBe(false)
  })
})
