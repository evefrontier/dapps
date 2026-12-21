import {
  useCurrentAccount,
  useDAppKit,
  useWalletConnection,
  useWallets,
} from '@mysten/dapp-kit-react'
import type { ReactNode } from 'react'
import { createContext, useCallback, useEffect, useState } from 'react'
import { EVE_VAULT_DOWNLOAD_URL, STORAGE_KEYS } from '../config/constants'
import { createLogger } from '../core/logger'
import { type AutoConnectSession, runAutoConnect } from './autoConnect'
import { pickConnectWallet } from './connectWallet'
import { SupportedWallets, type VaultContextType } from './types'

const log = createLogger()

/** Context behind {@link useConnection}; provided by {@link VaultProvider}. @category Providers */
export const VaultContext = createContext<VaultContextType>({
  currentAccount: null,
  walletAddress: undefined,
  hasEveVault: false,
  isConnected: false,
  isConnecting: false,
  connectError: null,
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
 *
 * `handleConnect` connects the client wallet or the EVE Vault extension, and
 * otherwise EVE Vault's web wallet (phones included); other Sui wallets are
 * never used. With none of them registered it opens the EVE Vault download
 * page ({@link EVE_VAULT_DOWNLOAD_URL}).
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
  const [connectError, setConnectError] = useState<Error | null>(null)

  const eveWallet = pickConnectWallet(wallets)
  const clientWallet = wallets.find((wallet) =>
    wallet.name.includes(SupportedWallets.EVE_FRONTIER_CLIENT_WALLET),
  )

  const connect = useCallback(
    async (wallet: typeof eveWallet) => {
      if (!wallet) {
        log.warn('No wallet available to connect')
        return
      }
      setIsConnecting(true)
      setConnectError(null)
      try {
        await dAppKit.connectWallet({ wallet })
        writeFlag(STORAGE_KEYS.CONNECTED, true)
        writeFlag(STORAGE_KEYS.DISCONNECTED, false)
        log.info('[DappKit] Connected to wallet:', wallet.name)
      } catch (error) {
        log.error('[DappKit] Failed to connect wallet:', error)
        setConnectError(
          error instanceof Error ? error : new Error(String(error)),
        )
      } finally {
        setIsConnecting(false)
      }
    },
    [dAppKit],
  )

  const handleConnect = useCallback(() => {
    if (!eveWallet) {
      // No EVE wallet, not even the web wallet: send the user to get EVE Vault
      log.info('[DappKit] EVE Vault not found, opening its download page')
      window.open(EVE_VAULT_DOWNLOAD_URL, '_blank', 'noopener,noreferrer')
      return
    }
    void connect(eveWallet)
  }, [connect, eveWallet])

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
        connectError,
        handleConnect,
        handleDisconnect,
      }}
    >
      {children}
    </VaultContext.Provider>
  )
}

export default VaultProvider
