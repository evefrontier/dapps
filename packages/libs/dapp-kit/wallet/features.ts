/**
 * EVE Frontier Wallet Standard Feature Extensions
 *
 * Custom wallet features for EVE Frontier dApps that extend the
 * standard Sui wallet capabilities.
 */

import type { SponsoredTransactionInput as WalletCoreSponsoredTransactionInput } from '@evefrontier/wallet-core/sponsored-transaction'
import { EVEFRONTIER_SPONSORED_TRANSACTION } from './sponsoredTransaction'

/**
 * Input for a sponsored transaction request.
 *
 * @category Types
 */
export type SponsoredTransactionInput = WalletCoreSponsoredTransactionInput

/**
 * Sponsored tx args; `account` and `tenant` are resolved by the hook and not sent to the wallet.
 * @category Types
 */
export type SponsoredTransactionArgs = SponsoredTransactionInput & {
  account?: string
  tenant?: string
}

// TODO: Add TypeDoc for SponsoredTransactionOutput, SponsoredTransactionMethod, and
// EveFrontierSponsoredTransactionFeature — either here once re-export doc support lands,
// or upstream in wallet-core.
export type {
  SponsoredTransactionMethod,
  SponsoredTransactionOutput,
} from '@evefrontier/wallet-core/sponsored-transaction'
export type { EveVaultWalletFeatures as EveFrontierSponsoredTransactionFeature } from '@evefrontier/wallet-core/wallet-features'

// ============================================================================
// Type Guards
// ============================================================================

/**
 * Check if a wallet supports the sponsored transaction feature.
 * Supports array-shaped features like UIWallet object shape (list of feature names).
 *
 * @category Wallet
 */
export function supportsSponsoredTransaction(features: unknown): boolean {
  if (Array.isArray(features)) {
    return (features as string[]).includes(EVEFRONTIER_SPONSORED_TRANSACTION)
  }
  return false
}
