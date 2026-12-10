import {
  useCurrentAccount,
  useDAppKit,
  useWalletConnection,
  useWallets,
} from '@mysten/dapp-kit-react'
import type { ReactNode } from 'react'
import { createContext, useCallback, useEffect, useState } from 'react'
import { SupportedWallets, type VaultContextType } from '../types'
import { createLogger, STORAGE_KEYS } from '../utils'
import { type AutoConnectSession, runAutoConnect } from '../utils/autoConnect'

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

// Module-level so the auto-connect runs at most once per page load
// (persists across component remounts caused by wallet state changes)
const autoConnectSession: AutoConnectSession = { attempted: false }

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
 * restored by Mysten dapp-kit's own silent reconnect of a previous session.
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

  const connect = useCallback(
    async (wallet: typeof fallbackWallet) => {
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

  useEffect(
    () =>
      runAutoConnect({
        state: {
          autoConnect,
          status,
          hasClientWallet: !!clientWallet,
          userDisconnected: readFlag(STORAGE_KEYS.DISCONNECTED),
        },
        session: autoConnectSession,
        getLiveStatus: () => dAppKit.stores.$connection.get().status,
        connect: () => void connect(clientWallet),
      }),
    [autoConnect, clientWallet, status, dAppKit, connect],
  )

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
