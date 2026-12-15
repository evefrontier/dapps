import type {
  SponsoredTransactionArgs,
  SponsoredTransactionOutput,
} from './features'

/**
 * Available sponsored transaction actions
 *
 * @external SponsoredTransactionActions is defined in @evefrontier/wallet-core to ensure consistency between wallet and dapp-kit
 * @category Types
 *
 * TODO: This typedoc is not working when re-exported from wallet-core
 */
export { SponsoredTransactionActions } from '@evefrontier/wallet-core/sponsored-transaction'

/** @category Types */
export type SendSponsoredTransactionFn = (
  input: SponsoredTransactionArgs,
  options?: {
    onSuccess?: (data: SponsoredTransactionOutput) => void
    onError?: (error: Error) => void
  },
) => Promise<SponsoredTransactionOutput>

// ============================================================================
// Feature Identifiers
// ============================================================================

/**
 * Feature identifier for sponsored transactions.
 * Wallets implementing this feature can request gas sponsorship from
 * the EVE Frontier sponsored-transaction backend service.
 *
 * TODO: This typedoc is not working when re-exported from wallet-core
 * @category Wallet
 */
export type { SponsoredTransactionMetadata } from '@evefrontier/wallet-core/sponsored-transaction'

export { EVEFRONTIER_SPONSORED_TRANSACTION } from '@evefrontier/wallet-core/wallet-features'
