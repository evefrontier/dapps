import {
  getMvrCache,
  TENANT_CONFIG,
  TenantId,
  getWorldType as walletCoreGetWorldType,
  worldMvrName,
} from '@evefrontier/wallet-core/tenant'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getObjectRegistryType,
  getWorldCallPackageId,
  getWorldPackageId,
  getWorldTier,
  getWorldType,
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
})
