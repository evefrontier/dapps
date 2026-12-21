/**
 * EVE Frontier Wallet Standard Extensions
 *
 * Provides custom wallet sponsored transaction features, and EVE Vault's web
 * wallet for players without the extension.
 */

// EVE Vault on the web
export { DappError, DappErrorCode } from './errors'
export type {
  EveFrontierSponsoredTransactionFeature,
  SponsoredTransactionArgs,
  SponsoredTransactionInput,
  SponsoredTransactionMethod,
  SponsoredTransactionOutput,
} from './features'
// Feature definitions and types
export { supportsSponsoredTransaction } from './features'
// Utility functions
export {
  getSponsoredTransactionFeature,
  walletSupportsSponsoredTransaction,
} from './utils'
export { VAULT_HELLO_ACK_TYPE, VAULT_HELLO_TYPE } from './vaultRequest'
export {
  EveVaultWebWallet,
  type EveVaultWebWalletFeatures,
  registerEveVaultWebWallet,
} from './webWallet'
