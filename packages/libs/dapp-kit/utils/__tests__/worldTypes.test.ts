import {
  getMvrCache,
  TENANT_CONFIG,
  TenantId,
  getWorldType as walletCoreGetWorldType,
  worldMvrName,
} from '@evefrontier/wallet-core/tenant'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearWorldCallPackageCache,
  getObjectRegistryType,
  getWorldCallPackageId,
  getWorldPackageId,
  getWorldTier,
  getWorldType,
  resolveWorldCallPackageId,
  tryGetWorldCallPackageId,
} from '../mvr/worldTypes'

// Dev deployment of world-contracts core, from the embedded MVR snapshot
const DEV_CORE_PACKAGE_ID =
  '0xe0c6d46f896a6142f317da5d5eda933241673e3d36d9df0207111554bed1cbaf'

describe('world type resolution', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  describe('getWorldTier', () => {
    it('prefers VITE_EVE_WORLD_TIER over the tenant', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      expect(getWorldTier(TenantId.STILLNESS)).toBe('dev')
    })

    it("falls back to the tenant's world tier", () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', '')
      expect(getWorldTier(TenantId.UTOPIA)).toBe(
        TENANT_CONFIG[TenantId.UTOPIA].worldTier,
      )
    })

    it('throws on an invalid VITE_EVE_WORLD_TIER', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'staging')
      expect(() => getWorldTier()).toThrow(
        'Invalid VITE_EVE_WORLD_TIER "staging"',
      )
    })

    it('throws for an unknown tenant with no env tier', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', '')
      expect(() => getWorldTier('my-local-tenant')).toThrow(
        'No world tier for tenant "my-local-tenant"',
      )
    })
  })

  describe('with the dev tier', () => {
    it('resolves core types to the dev core package', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      expect(getWorldType('core::entity_key::EntityKey')).toBe(
        `${DEV_CORE_PACKAGE_ID}::entity_key::EntityKey`,
      )
      expect(getObjectRegistryType()).toBe(
        `${DEV_CORE_PACKAGE_ID}::object_registry::ObjectRegistry`,
      )
    })

    it('resolves package ids', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      expect(getWorldPackageId('core')).toBe(DEV_CORE_PACKAGE_ID)
    })
  })

  it("resolves a tenant's types on its tier", () => {
    vi.stubEnv('VITE_EVE_WORLD_TIER', '')
    // stillness runs the live tier
    expect(
      getWorldType('core::entity_key::EntityKey', TenantId.STILLNESS),
    ).toBe(walletCoreGetWorldType('live', 'core::entity_key::EntityKey'))
  })

  describe('tryGetWorldCallPackageId', () => {
    it('is the call package id where the snapshot has one', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      expect(tryGetWorldCallPackageId('power')).toBe(
        getWorldCallPackageId('power'),
      )
    })

    it('resolves the live tier from the testnet snapshot', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', '')
      const packages: Record<string, string> = getMvrCache('testnet').packages
      expect(tryGetWorldCallPackageId('power', TenantId.STILLNESS)).toBe(
        packages[worldMvrName('power', 'live')],
      )
      expect(getWorldCallPackageId('power', TenantId.STILLNESS)).toBe(
        packages[worldMvrName('power', 'live')],
      )
    })

    it('is null for an unknown tenant', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', '')
      expect(tryGetWorldCallPackageId('power', 'my-local-tenant')).toBeNull()
    })
  })

  describe('resolveWorldCallPackageId', () => {
    const UPGRADED = `0x${'b'.repeat(64)}`
    const NEWEST = `0x${'c'.repeat(64)}`

    type Page = {
      versions: { packageId?: string; version?: bigint }[]
      nextPageToken?: Uint8Array
    }
    const clientWith = (...pages: (Page | Error)[]) => {
      const listPackageVersions = vi.fn()
      for (const page of pages) {
        if (page instanceof Error)
          listPackageVersions.mockRejectedValueOnce(page)
        else listPackageVersions.mockResolvedValueOnce({ response: page })
      }
      return {
        client: { movePackageService: { listPackageVersions } } as never,
        listPackageVersions,
      }
    }

    afterEach(() => {
      clearWorldCallPackageCache()
      vi.useRealTimers()
    })

    it('is the highest version across every page of the history', async () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      const snapshotId = getWorldCallPackageId('power')
      const { client, listPackageVersions } = clientWith(
        {
          versions: [
            { packageId: NEWEST, version: 3n },
            { packageId: snapshotId, version: 1n },
          ],
          nextPageToken: new Uint8Array([1]),
        },
        { versions: [{ packageId: UPGRADED, version: 2n }] },
      )
      await expect(resolveWorldCallPackageId(client, 'power')).resolves.toBe(
        NEWEST,
      )
      expect(listPackageVersions).toHaveBeenCalledTimes(2)
      expect(listPackageVersions.mock.calls[0]?.[0]).toEqual({
        packageId: snapshotId,
      })
      expect(listPackageVersions.mock.calls[1]?.[0]).toEqual({
        packageId: snapshotId,
        pageToken: new Uint8Array([1]),
      })
    })

    it('reuses a found version for five minutes', async () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      vi.useFakeTimers()
      const { client, listPackageVersions } = clientWith(
        { versions: [{ packageId: UPGRADED, version: 2n }] },
        { versions: [{ packageId: NEWEST, version: 3n }] },
      )
      await resolveWorldCallPackageId(client, 'power')
      vi.advanceTimersByTime(4 * 60_000)
      await expect(resolveWorldCallPackageId(client, 'power')).resolves.toBe(
        UPGRADED,
      )
      expect(listPackageVersions).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(60_000)
      await expect(resolveWorldCallPackageId(client, 'power')).resolves.toBe(
        NEWEST,
      )
    })

    it('falls back to the snapshot id when the lookup fails', async () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      const { client } = clientWith(new Error('unavailable'))
      await expect(resolveWorldCallPackageId(client, 'power')).resolves.toBe(
        getWorldCallPackageId('power'),
      )
    })

    it('retries a failed lookup only after 30 seconds', async () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      vi.useFakeTimers()
      const { client, listPackageVersions } = clientWith(
        new Error('unavailable'),
        { versions: [{ packageId: UPGRADED, version: 2n }] },
      )
      await resolveWorldCallPackageId(client, 'power')
      vi.advanceTimersByTime(29_000)
      await expect(resolveWorldCallPackageId(client, 'power')).resolves.toBe(
        getWorldCallPackageId('power'),
      )
      expect(listPackageVersions).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(1_000)
      await expect(resolveWorldCallPackageId(client, 'power')).resolves.toBe(
        UPGRADED,
      )
    })

    it('retries an empty history only after 30 seconds', async () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      vi.useFakeTimers()
      const { client, listPackageVersions } = clientWith({ versions: [] })
      await expect(resolveWorldCallPackageId(client, 'power')).resolves.toBe(
        getWorldCallPackageId('power'),
      )
      await resolveWorldCallPackageId(client, 'power')
      expect(listPackageVersions).toHaveBeenCalledTimes(1)
    })

    it('shares one lookup between concurrent callers', async () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      const { client, listPackageVersions } = clientWith({
        versions: [{ packageId: UPGRADED, version: 2n }],
      })
      await expect(
        Promise.all([
          resolveWorldCallPackageId(client, 'power'),
          resolveWorldCallPackageId(client, 'power'),
        ]),
      ).resolves.toEqual([UPGRADED, UPGRADED])
      expect(listPackageVersions).toHaveBeenCalledTimes(1)
    })

    it('keeps the last found version when a later lookup fails', async () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      vi.useFakeTimers()
      const { client } = clientWith(
        { versions: [{ packageId: UPGRADED, version: 2n }] },
        new Error('unavailable'),
      )
      await resolveWorldCallPackageId(client, 'power')
      vi.advanceTimersByTime(5 * 60_000)
      await expect(resolveWorldCallPackageId(client, 'power')).resolves.toBe(
        UPGRADED,
      )
    })
  })
})
