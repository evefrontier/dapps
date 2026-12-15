import type { EntityData } from '@evefrontier/dapp-kit'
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
  createAndAttachManifest,
  createManifest,
  detachManifest,
  MAX_MANIFEST_NAME_BYTES,
  ManifestIdUnreadError,
  manifestIdFromEvent,
  readCreatedManifestId,
  validateManifestName,
} from '../manifestTx'
import {
  confirmManifests,
  getManifestSnapshot,
  resetManifests,
  scopeManifests,
} from '../sessionManifests'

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
