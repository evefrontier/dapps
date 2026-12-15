import type { WalletAccount } from '@mysten/wallet-standard'
import type { UpdateTransport } from '../utils/constants'
import type { EntityData, EntityOwner } from './entity'
import { Severity } from './types'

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
  handleConnect: () => void
  handleDisconnect: () => void
}

/** Names of the wallets dapp-kit connects. @category Wallet */
export enum SupportedWallets {
  EVE_VAULT = 'Eve Vault',
  EVE_FRONTIER_CLIENT_WALLET = 'EVE Frontier Client Wallet',
}

/**
 * Smart object context: entity, owner, loading, error, and refetch.
 * @category Types
 */
export interface SmartObjectContextType {
  tenant: string
  /** The selected world entity and its components */
  entity: EntityData | null
  /** Who controls the entity, resolved from its AccessCap */
  entityOwner: EntityOwner | null
  loading: boolean
  error: string | null
  refetch: () => Promise<void>
  /** How the entity (and what hangs off it, such as its manifest) is kept up to date */
  updateTransport: UpdateTransport
}

/** A success notification for {@link NotificationContextType.notify}. @category Types */
export interface NotifySuccess {
  type: Severity.Success
  /** Digest of the transaction that succeeded */
  txHash?: string
  message?: string
  /** Called when the notification is closed */
  onSuccess?: () => void
}

/** An error, warning or info notification for {@link NotificationContextType.notify}. @category Types */
export interface NotifyOther {
  type: Severity.Error | Severity.Warning | Severity.Info
  message?: string
}

/** @category Types */
export interface NotificationContextType {
  notify: (notification: NotifySuccess | NotifyOther) => void
  notification: NotificationState
  handleClose: () => void
}

/** @category Types */
export interface NotificationState {
  message: string
  txHash: string
  onSuccess: () => void
  severity: Severity
  handleClose: () => void
  isOpen: boolean
}
