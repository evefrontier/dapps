import type { WalletAccount } from '@mysten/wallet-standard'

/**
 * Vault context: account, connection state, and connect/disconnect handlers.
 * @category Types
 */
export interface VaultContextType {
  currentAccount: WalletAccount | null
  walletAddress: string | undefined
  hasEveVault: boolean
  isConnected: boolean
  /** A connect is in progress (including an auto-connect on load) */
  isConnecting: boolean
  /** Why the last connect failed, e.g. a `DappError` from EVE Vault;
   *  `null` once a new connect starts */
  connectError: Error | null
  handleConnect: () => void
  handleDisconnect: () => void
}

/** Names of the wallets dapp-kit connects. @category Wallet */
export enum SupportedWallets {
  EVE_VAULT = 'Eve Vault',
  /** EVE Vault's web app, used without the extension: see {@link EveVaultWebWallet} */
  EVE_VAULT_WEB = 'Eve Vault Web',
  EVE_FRONTIER_CLIENT_WALLET = 'EVE Frontier Client Wallet',
}
