import {
  useCurrentAccount,
  useDAppKit,
  useWalletConnection,
  useWallets,
} from '@mysten/dapp-kit-react'
import type { ReactNode } from 'react'
import { createContext, useCallback, useEffect, useRef, useState } from 'react'
import { SupportedWallets, type VaultContextType } from '../types'
import { createLogger, STORAGE_KEYS } from '../utils'
import { autoConnectTarget } from '../utils/autoConnect'

const log = createLogger()

/** @category Providers */
export const VaultContext = createContext<VaultContextType>({
  currentAccount: null,
  walletAddress: undefined,
  hasEveVault: false,
  isConnected: false,
  isConnecting: false,
  handleConnect: () => {},
  handleDisconnect: () => {},
})

// Module-level flag so the auto-connect runs at most once per page load
// (persists across component remounts caused by wallet state changes)
let globalAutoConnectAttempted = false

const readFlag = (key: string): boolean => {
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

const writeFlag = (key: string, value: boolean) => {
  try {
    if (value) localStorage.setItem(key, 'true')
    else localStorage.removeItem(key)
  } catch {
    // Storage unavailable (private mode, blocked site data): nothing to remember
  }
}

/**
 * VaultProvider manages the Sui wallet connection through
 * @mysten/dapp-kit-react.
 *
 * On load, with `autoConnect`, it connects the in-game EVE Frontier Client
 * Wallet on its own, even on a first visit, unless the user disconnected on
 * purpose. EVE Vault (and the client wallet without `autoConnect`) is only
 * reconnected when this browser connected before.
 * @category Providers
 */
const VaultProvider = ({
  children,
  autoConnect = false,
}: {
  children: ReactNode
  /** Connect the in-game client wallet on load, including a first visit */
  autoConnect?: boolean
}) => {
  const currentAccount = useCurrentAccount()
  const dAppKit = useDAppKit()
  const { status } = useWalletConnection()
  const wallets = useWallets()
  const [isConnecting, setIsConnecting] = useState(false)

  const eveWallet = wallets.find(
    (wallet) =>
      wallet.name.includes(SupportedWallets.EVE_FRONTIER_CLIENT_WALLET) ||
      wallet.name.includes(SupportedWallets.EVE_VAULT),
  )
  const clientWallet = wallets.find((wallet) =>
    wallet.name.includes(SupportedWallets.EVE_FRONTIER_CLIENT_WALLET),
  )
  const fallbackWallet = eveWallet ?? wallets[0]

  const hasAttemptedAutoConnect = useRef(false)

  const connect = useCallback(
    async (
      wallet: typeof fallbackWallet,
      { forgetOnFailure = false }: { forgetOnFailure?: boolean } = {},
    ) => {
      if (!wallet) {
        log.warn('No wallet available to connect')
        return
      }
      setIsConnecting(true)
      try {
        await dAppKit.connectWallet({ wallet })
        writeFlag(STORAGE_KEYS.CONNECTED, true)
        writeFlag(STORAGE_KEYS.DISCONNECTED, false)
        log.info('[DappKit] Connected to wallet:', wallet.name)
      } catch (error) {
        log.error('[DappKit] Failed to connect wallet:', error)
        // A failed reconnect (declined, or access revoked in the wallet) should
        // not be retried on every load: wait for the user to connect again
        if (forgetOnFailure) writeFlag(STORAGE_KEYS.CONNECTED, false)
      } finally {
        setIsConnecting(false)
      }
    },
    [dAppKit],
  )

  const handleConnect = useCallback(() => {
    void connect(fallbackWallet)
  }, [connect, fallbackWallet])

  const handleDisconnect = useCallback(() => {
    dAppKit
      .disconnectWallet()
      .then(() => {
        writeFlag(STORAGE_KEYS.CONNECTED, false)
        writeFlag(STORAGE_KEYS.DISCONNECTED, true)
        log.info('[DappKit] Wallet disconnected')
      })
      .catch((error: unknown) => {
        log.error('[DappKit] Failed to disconnect wallet:', error)
      })
  }, [dAppKit])

  const markAttempted = () => {
    hasAttemptedAutoConnect.current = true
    globalAutoConnectAttempted = true
  }

  useEffect(() => {
    // Auto-connect belongs to the initial load only. Once any connection has
    // been made (Mysten's restore, a click, or our own attempt), a later drop
    // back to `disconnected` (vault locked, session revoked) must not reconnect.
    if (status === 'connected') {
      markAttempted()
      return
    }

    const state = {
      autoConnect,
      hasClientWallet: !!clientWallet,
      hasEveWallet: !!eveWallet,
      previouslyConnected: readFlag(STORAGE_KEYS.CONNECTED),
      userDisconnected: readFlag(STORAGE_KEYS.DISCONNECTED),
      alreadyAttempted:
        hasAttemptedAutoConnect.current || globalAutoConnectAttempted,
    }
    if (!autoConnectTarget({ ...state, status })) return

    // Let Mysten's restore claim the connection first: it moves to
    // `reconnecting` asynchronously, so re-check its live status a tick later.
    const timer = setTimeout(() => {
      const liveStatus = dAppKit.stores.$connection.get().status
      const target = autoConnectTarget({ ...state, status: liveStatus })
      if (!target) return
      markAttempted()
      void connect(target === 'inGame' ? clientWallet : eveWallet, {
        forgetOnFailure: target === 'reconnect',
      })
    }, 0)
    return () => clearTimeout(timer)
  }, [autoConnect, clientWallet, eveWallet, status, dAppKit, connect])

  return (
    <VaultContext.Provider
      value={{
        walletAddress: currentAccount?.address,
        currentAccount,
        hasEveVault: !!eveWallet,
        isConnected: !!currentAccount,
        isConnecting:
          isConnecting || status === 'connecting' || status === 'reconnecting',
        handleConnect,
        handleDisconnect,
      }}
    >
      {children}
    </VaultContext.Provider>
  )
}

export default VaultProvider
