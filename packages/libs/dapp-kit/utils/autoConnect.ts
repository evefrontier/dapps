/** Mysten dapp-kit wallet connection status. */
export type WalletConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'reconnecting'
  | 'connected'

/** Which wallet the provider connects on its own. @category Utils */
export type AutoConnectTarget = 'inGame' | 'reconnect'

/** Inputs to {@link autoConnectTarget}. @category Utils */
export interface AutoConnectState {
  /** Connect the in-game client wallet on load (the `autoConnect` provider prop) */
  autoConnect: boolean
  /** Mysten dapp-kit connection status; only `'disconnected'` may auto-connect */
  status: WalletConnectionStatus
  /** The in-game EVE Frontier Client Wallet (zk-signer injector) is registered */
  hasClientWallet: boolean
  /** An EVE wallet (EVE Vault or the client wallet) is registered */
  hasEveWallet: boolean
  /** This browser connected through the provider before */
  previouslyConnected: boolean
  /** The user disconnected on purpose and has not connected since */
  userDisconnected: boolean
  /** An auto-connect was already attempted in this page load */
  alreadyAttempted: boolean
}

/**
 * Which wallet, if any, the provider should connect on its own.
 *
 * - `'inGame'`: with `autoConnect`, connect the in-game client wallet, even on
 *   a first visit, unless the user disconnected on purpose.
 * - `'reconnect'`: otherwise, reconnect the EVE wallet (EVE Vault or the client
 *   wallet) only if this browser connected before. EVE Vault is never connected
 *   on a first visit.
 *
 * Waits for Mysten's own restore to finish (status `'disconnected'`), so the
 * two never connect at once.
 * @category Utils
 */
export const autoConnectTarget = ({
  autoConnect,
  status,
  hasClientWallet,
  hasEveWallet,
  previouslyConnected,
  userDisconnected,
  alreadyAttempted,
}: AutoConnectState): AutoConnectTarget | null => {
  if (alreadyAttempted || status !== 'disconnected') return null
  if (autoConnect && hasClientWallet && !userDisconnected) return 'inGame'
  if (hasEveWallet && previouslyConnected) return 'reconnect'
  return null
}
