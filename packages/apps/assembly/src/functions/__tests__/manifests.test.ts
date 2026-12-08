import type { EntityData } from '@evefrontier/dapp-kit'
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const graphql = vi.hoisted(() => vi.fn())

vi.mock('@evefrontier/dapp-kit', () => ({
  createLogger: () => ({ info: vi.fn(), error: vi.fn() }),
  executeGraphQLQuery: graphql,
  ENTITY_MANIFEST_QUERY_KEY: 'entityManifest',
  SponsoredTransactionActions: {
    MANIFEST_CREATE: 'manifest-create',
    MANIFEST_ATTACH: 'manifest-attach',
    MANIFEST_DETACH: 'manifest-detach',
  },
}))

import {
  attachManifest,
  confirmManifests,
  createAndAttachManifest,
  createManifest,
  detachManifest,
  getManifestSnapshot,
  MAX_MANIFEST_NAME_BYTES,
  ManifestIdUnreadError,
  manifestIdFromEvent,
  mergeManifests,
  readCreatedManifestId,
  resetManifests,
  scopeManifests,
  validateManifestName,
  waitForCachedRoster,
  waitForRoster,
} from '../manifests'

const entity = { key: { id: '77', tenant: 'test' } } as EntityData
const MANIFEST = `0x${'ab'.repeat(32)}`

const created = (json: unknown = { manifest_id: MANIFEST }) => ({
  data: {
    transaction: {
      effects: {
        events: {
          nodes: [
            { contents: { type: { repr: '0x1::other::Thing' }, json: {} } },
            {
              contents: {
                type: { repr: '0xaa::manifest::ManifestCreated' },
                json,
              },
            },
          ],
        },
      },
    },
  },
})

beforeEach(() => {
  graphql.mockReset()
  resetManifests()
})
afterEach(() => vi.useRealTimers())

describe('validateManifestName', () => {
  it('needs a name', () => {
    expect(validateManifestName('   ')).toBe('Enter a name.')
  })

  it('caps the name in bytes, not characters', () => {
    expect(validateManifestName('a'.repeat(MAX_MANIFEST_NAME_BYTES))).toBeNull()
    expect(validateManifestName('é'.repeat(33))).toMatch(/64 bytes/)
  })
})

describe('manifestIdFromEvent', () => {
  it('finds the manifest id by its field name', () => {
    expect(manifestIdFromEvent({ author: '0x1', manifest_id: MANIFEST })).toBe(
      MANIFEST,
    )
  })

  it('prefers manifest_id over another field naming the manifest', () => {
    const cap = `0x${'cd'.repeat(32)}`
    expect(
      manifestIdFromEvent({ manifest_cap_id: cap, manifest_id: MANIFEST }),
    ).toBe(MANIFEST)
  })

  it('never takes the cap’s id for the manifest’s', () => {
    const cap = `0x${'cd'.repeat(32)}`
    expect(manifestIdFromEvent({ manifest_cap: cap })).toBeNull()
    expect(
      manifestIdFromEvent({ manifest_cap: cap, new_manifest: MANIFEST }),
    ).toBe(MANIFEST)
  })

  it('finds nothing without a manifest id', () => {
    expect(manifestIdFromEvent({ author: MANIFEST })).toBeNull()
    expect(manifestIdFromEvent(null)).toBeNull()
  })
})

describe('readCreatedManifestId', () => {
  it('reads the id from the ManifestCreated event', async () => {
    graphql.mockResolvedValue(created())
    await expect(readCreatedManifestId('D1')).resolves.toBe(MANIFEST)
    expect(graphql).toHaveBeenCalledWith(expect.any(String), { digest: 'D1' })
  })

  it('retries while the indexer catches up, then gives up', async () => {
    vi.useFakeTimers()
    graphql.mockResolvedValue({ data: { transaction: null } })
    const result = expect(readCreatedManifestId('D1')).rejects.toThrow(
      "Couldn't read the new manifest's id",
    )
    await vi.runAllTimersAsync()
    await result
    expect(graphql).toHaveBeenCalledTimes(7)
  })

  it('backs off for about 15s before giving up', async () => {
    vi.useFakeTimers()
    graphql.mockResolvedValue({ data: { transaction: null } })
    const result = readCreatedManifestId('D1').catch(() => 'gave up')
    await vi.advanceTimersByTimeAsync(14_000)
    expect(graphql).toHaveBeenCalledTimes(6)
    await vi.advanceTimersByTimeAsync(1_000)
    await expect(result).resolves.toBe('gave up')
  })
})

describe('manifest transactions', () => {
  it('creates a manifest, reading its id from the event', async () => {
    const send = vi
      .fn()
      .mockResolvedValue({ digest: 'D1', executionStatus: 'success' })
    graphql.mockResolvedValue(created())
    const result = await createManifest({
      name: ' Ridge crew ',
      sendSponsoredTransaction: send,
    })
    expect(send).toHaveBeenCalledWith({
      txAction: 'manifest-create',
      name: 'Ridge crew',
    })
    expect(result.manifestId).toBe(MANIFEST)
    expect(getManifestSnapshot().manifests).toEqual([
      { id: MANIFEST, name: 'Ridge crew', controllers: 1 },
    ])
  })

  it('says it was created when its id cannot be read', async () => {
    vi.useFakeTimers()
    const send = vi
      .fn()
      .mockResolvedValue({ digest: 'D1', executionStatus: 'success' })
    graphql.mockResolvedValue({ data: { transaction: null } })
    const result = createAndAttachManifest({
      entity,
      name: 'Ridge crew',
      sendSponsoredTransaction: send,
    }).catch((error: unknown) => error)
    await vi.runAllTimersAsync()
    const error = await result
    expect(error).toBeInstanceOf(ManifestIdUnreadError)
    expect((error as ManifestIdUnreadError).digest).toBe('D1')
    // Never attached: there is no id to attach
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('does not publish a manifest into the scope the wallet switched to', async () => {
    scopeManifests('0xa:t')
    let finish!: (value: { digest: string; executionStatus: string }) => void
    const send = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    graphql.mockResolvedValue(created())
    const result = createManifest({
      name: 'Ridge crew',
      sendSponsoredTransaction: send,
    })
    scopeManifests('0xb:t')
    finish({ digest: 'D1', executionStatus: 'success' })
    await expect(result).resolves.toMatchObject({ manifestId: MANIFEST })
    expect(getManifestSnapshot().manifests).toEqual([])
  })

  it('reports a failed execution, not an unread id', async () => {
    const send = vi.fn().mockResolvedValue({
      digest: 'D1',
      executionStatus: 'failure',
      executionErrorMessage: 'MoveAbort',
    })
    await expect(
      createManifest({ name: 'Ridge crew', sendSponsoredTransaction: send }),
    ).rejects.toThrow('MoveAbort')
    expect(graphql).not.toHaveBeenCalled()
    expect(getManifestSnapshot().manifests).toEqual([])
  })

  it('drops a session manifest once the chain confirms it', async () => {
    const send = vi
      .fn()
      .mockResolvedValue({ digest: 'D1', executionStatus: 'success' })
    graphql.mockResolvedValue(created())
    await createManifest({ name: 'Ridge crew', sendSponsoredTransaction: send })
    confirmManifests(new Set([MANIFEST]))
    expect(getManifestSnapshot().manifests).toEqual([])
  })

  it('does not send an unusable name', async () => {
    const send = vi.fn()
    await expect(
      createManifest({ name: ' ', sendSponsoredTransaction: send }),
    ).rejects.toThrow('Enter a name.')
    expect(send).not.toHaveBeenCalled()
  })

  it('attaches by the Assembly’s entity id', async () => {
    const send = vi.fn().mockResolvedValue({ digest: 'D2' })
    await attachManifest({
      entity,
      manifestId: MANIFEST,
      sendSponsoredTransaction: send,
    })
    expect(send).toHaveBeenCalledWith({
      txAction: 'manifest-attach',
      entityId: '77',
      manifestId: MANIFEST,
    })
  })

  it('rethrows a rejected attach', async () => {
    const send = vi.fn().mockRejectedValue(new Error('409'))
    await expect(
      attachManifest({
        entity,
        manifestId: MANIFEST,
        sendSponsoredTransaction: send,
      }),
    ).rejects.toThrow('409')
  })

  it('detaches and keeps the manifest', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ digest: 'D1', executionStatus: 'success' })
      .mockResolvedValueOnce({ digest: 'D2' })
      .mockResolvedValueOnce({ digest: 'D3' })
    graphql.mockResolvedValue(created())
    await createAndAttachManifest({
      entity,
      name: 'Ridge crew',
      sendSponsoredTransaction: send,
    })
    await detachManifest({ entity, sendSponsoredTransaction: send })
    expect(send).toHaveBeenLastCalledWith({
      txAction: 'manifest-detach',
      entityId: '77',
    })
    expect(getManifestSnapshot().manifests).toHaveLength(1)
  })

  it('creates then attaches, two transactions', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ digest: 'D1', executionStatus: 'success' })
      .mockResolvedValueOnce({ digest: 'D2' })
    graphql.mockResolvedValue(created())
    const result = await createAndAttachManifest({
      entity,
      name: 'Ridge crew',
      sendSponsoredTransaction: send,
    })
    expect(result).toEqual({ digest: 'D2' })
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith({
      txAction: 'manifest-attach',
      entityId: '77',
      manifestId: MANIFEST,
    })
  })
})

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

describe('mergeManifests', () => {
  const m = (id: string, controllers: number | null) => ({
    id,
    name: `name-${id}`,
    controllers,
  })

  it('lists the chain manifests, then session ones the chain lacks', () => {
    expect(
      mergeManifests([m('0xa', 3), m('0xb', 1)], [m('0xc', 0), m('0xb', 0)]),
    ).toEqual([m('0xa', 3), m('0xb', 1), m('0xc', 0)])
  })

  it('keeps the session ones when the chain read gave none', () => {
    expect(mergeManifests([], [m('0xc', 0)])).toEqual([m('0xc', 0)])
  })
})
