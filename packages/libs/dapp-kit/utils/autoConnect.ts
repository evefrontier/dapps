/** Mysten dapp-kit wallet connection status. @category Utilities - Connection */
export type WalletConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'reconnecting'
  | 'connected'

/** Inputs to {@link shouldAutoConnect}. @category Utilities - Connection */
export interface AutoConnectState {
  /** Connect the in-game client wallet on load (the `autoConnect` provider prop) */
  autoConnect: boolean
  /** Mysten dapp-kit connection status; only `'disconnected'` may auto-connect */
  status: WalletConnectionStatus
  /** The in-game EVE Frontier Client Wallet (zk-signer injector) is registered */
  hasClientWallet: boolean
  /** The user disconnected on purpose and has not connected since */
  userDisconnected: boolean
  /** An auto-connect was already attempted in this page load */
  alreadyAttempted: boolean
}

/**
 * Whether the provider should connect the in-game client wallet on its own.
 *
 * With `autoConnect`, the client wallet is connected on load, even on a first
 * visit, unless the user disconnected on purpose. Other wallets (EVE Vault) are
 * never connected here: Mysten dapp-kit silently restores a previous session,
 * and a first connect needs the user's click.
 *
 * Waits for Mysten's own restore to finish (status `'disconnected'`), so the
 * two never connect at once.
 * @category Utilities - Connection
 */
export const shouldAutoConnect = ({
  autoConnect,
  status,
  hasClientWallet,
  userDisconnected,
  alreadyAttempted,
}: AutoConnectState): boolean =>
  autoConnect &&
  hasClientWallet &&
  !userDisconnected &&
  !alreadyAttempted &&
  status === 'disconnected'

/** Whether auto-connect has had its chance in this page load. */
export interface AutoConnectSession {
  attempted: boolean
}

/**
 * One run of the provider's auto-connect effect, kept out of React so its
 * timing can be tested against a fake connection store.
 *
 * - Any connection (Mysten's restore, a click, our own attempt) ends the
 *   session's auto-connect, so a later drop to `disconnected` (vault locked,
 *   session revoked) does not reconnect.
 * - Mysten moves to `reconnecting` asynchronously when it has a saved session,
 *   so the decision is re-checked against its live status a tick later.
 *
 * Returns a cleanup that cancels the pending check.
 * @internal
 */
export const runAutoConnect = ({
  state,
  session,
  getLiveStatus,
  connect,
}: {
  state: Omit<AutoConnectState, 'alreadyAttempted'>
  session: AutoConnectSession
  getLiveStatus: () => WalletConnectionStatus
  connect: () => void
}): (() => void) | undefined => {
  if (state.status === 'connected') {
    session.attempted = true
    return
  }
  const decide = (status: WalletConnectionStatus) =>
    shouldAutoConnect({ ...state, status, alreadyAttempted: session.attempted })
  if (!decide(state.status)) return

  const timer = setTimeout(() => {
    if (!decide(getLiveStatus())) return
    session.attempted = true
    connect()
  }, 0)
  return () => clearTimeout(timer)
}
