// Main provider

// =========================================
// Constants & Configuration
// =========================================
export {
  getObjectRegistryType,
  getPollingInterval,
  getSuiGraphqlEndpoint,
  getWorldCallPackageId,
  getWorldPackageId,
  getWorldTier,
  getWorldType,
  POLLING_INTERVAL,
  resolveWorldCallPackageId,
  STORAGE_KEYS,
  tryGetWorldCallPackageId,
} from './config/constants'
// =========================================
// Config
// =========================================
export { dAppKit } from './config/dapp-kit'
// =========================================
// GraphQL - Query execution & helper functions
// =========================================
export * from './graphql'
export type {
  UseSponsoredTransactionArgs,
  UseSponsoredTransactionError,
  UseSponsoredTransactionMutationOptions,
} from './hooks'
// Hooks
// Hook error types and sponsored transaction types
export {
  ENTITY_MANIFEST_QUERY_KEY,
  manifestQueryKeys,
  useCharacterDirectory,
  useCharacterSearch,
  useConnection,
  useEntityControllers,
  useEntityManifest,
  useEntityRole,
  useGridSnapshot,
  useMemberManifests,
  useNotification,
  useOwnedManifests,
  useSmartObject,
  useSponsoredTransaction,
  useTypeNames,
  WalletNoAccountSelectedError,
  WalletNotConnectedError,
  WalletSponsoredTransactionNotSupportedError,
} from './hooks'
export {
  EveFrontierProvider,
  NotificationContext,
  NotificationProvider,
  SmartObjectContext,
  SmartObjectProvider,
  VaultContext,
  VaultProvider,
} from './providers'
// =========================================
// Types (re-exported from ./types)
// =========================================
export * from './types'
// =========================================
// Utils (re-exported from ./utils)
// =========================================
export * from './utils'
export type {
  EveFrontierSponsoredTransactionFeature,
  SponsoredTransactionArgs,
  SponsoredTransactionInput,
  SponsoredTransactionMethod,
  SponsoredTransactionOutput,
} from './wallet'
// =========================================
// Wallet Standard Extensions
// =========================================
export {
  getSponsoredTransactionFeature,
  walletSupportsSponsoredTransaction,
} from './wallet'
