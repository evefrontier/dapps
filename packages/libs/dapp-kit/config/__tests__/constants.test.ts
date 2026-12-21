import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getEveCoinType,
  getSuiGraphqlEndpoint,
  getVaultWebOrigin,
  TenantId,
} from '../constants'

describe('constants', () => {
  // ============================================================================
  // getSuiGraphqlEndpoint
  // ============================================================================

  describe('getSuiGraphqlEndpoint', () => {
    it("returns the testnet URL for 'testnet'", () => {
      expect(getSuiGraphqlEndpoint('testnet')).toBe(
        'https://graphql.testnet.sui.io/graphql',
      )
    })

    it("returns devnet URL for 'devnet'", () => {
      expect(getSuiGraphqlEndpoint('devnet')).toBe(
        'https://graphql.devnet.sui.io/graphql',
      )
    })

    it("returns mainnet URL for 'mainnet'", () => {
      expect(getSuiGraphqlEndpoint('mainnet')).toBe(
        'https://graphql.mainnet.sui.io/graphql',
      )
    })

    it('defaults to the testnet URL when called with no argument', () => {
      expect(getSuiGraphqlEndpoint()).toBe(
        'https://graphql.testnet.sui.io/graphql',
      )
    })

    it('falls back to the testnet URL for an unknown network string', () => {
      expect(getSuiGraphqlEndpoint('unknown-net')).toBe(
        'https://graphql.testnet.sui.io/graphql',
      )
    })
  })

  // ============================================================================
  // getEveCoinType
  // ============================================================================

  describe('getEveCoinType', () => {
    it.each([
      [
        TenantId.TAUCETI,
        '0x6407060579895a8b30f7d30d2447046eb80ecc23f0c9acde09222b2a505583c9::EVE::EVE',
      ],
      [
        TenantId.TIAKI,
        '0x6407060579895a8b30f7d30d2447046eb80ecc23f0c9acde09222b2a505583c9::EVE::EVE',
      ],
      [
        TenantId.TESSERACT,
        '0x6407060579895a8b30f7d30d2447046eb80ecc23f0c9acde09222b2a505583c9::EVE::EVE',
      ],
      [
        TenantId.TETRA,
        '0x6407060579895a8b30f7d30d2447046eb80ecc23f0c9acde09222b2a505583c9::EVE::EVE',
      ],
      [
        TenantId.UTOPIA,
        '0x5a575ae8d55c0ee9a4486a5a7d227e682679ef3e34fe19ff3cac6bd17a04ccd6::EVE::EVE',
      ],
      [
        TenantId.STILLNESS,
        '0x6650288590f434ffcd4d12b00486980cfd686d70da31c72e115847b199dea363::EVE::EVE',
      ],
    ])('returns the EVE coin type for tenant %s', (tenantId, expected) => {
      expect(getEveCoinType(tenantId)).toBe(expected)
    })
  })

  // ============================================================================
  // getVaultWebOrigin
  // ============================================================================

  describe('getVaultWebOrigin', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
    })

    it("returns the vault of the tenant's world tier", () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', '')
      vi.stubEnv('VITE_EVE_VAULT_WEB_ORIGIN', '')
      expect(getVaultWebOrigin(TenantId.STILLNESS)).toBe(
        'https://evevault.evefrontier.com',
      )
      expect(getVaultWebOrigin(TenantId.LIMINALITY)).toBe(
        'https://ptu.evevault.evefrontier.com',
      )
      expect(getVaultWebOrigin(TenantId.UTOPIA)).toBe(
        'https://uat.evevault.evefrontier.com',
      )
      expect(getVaultWebOrigin(TenantId.TETRA)).toBe(
        'https://test.evevault.evefrontier.com',
      )
    })

    it('follows VITE_EVE_WORLD_TIER over the tenant', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'test')
      vi.stubEnv('VITE_EVE_VAULT_WEB_ORIGIN', '')
      expect(getVaultWebOrigin(TenantId.STILLNESS)).toBe(
        'https://test.evevault.evefrontier.com',
      )
    })

    it('uses VITE_EVE_VAULT_WEB_ORIGIN when set, as an origin', () => {
      vi.stubEnv('VITE_EVE_VAULT_WEB_ORIGIN', 'http://localhost:3005/')
      expect(getVaultWebOrigin(TenantId.STILLNESS)).toBe(
        'http://localhost:3005',
      )
    })

    it('throws for a tier with no web vault', () => {
      vi.stubEnv('VITE_EVE_WORLD_TIER', 'dev')
      vi.stubEnv('VITE_EVE_VAULT_WEB_ORIGIN', '')
      expect(() => getVaultWebOrigin()).toThrow(
        'No EVE Vault web app for the "dev" tier.',
      )
    })
  })
})
