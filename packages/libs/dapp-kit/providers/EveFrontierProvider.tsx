import { DAppKitProvider } from '@mysten/dapp-kit-react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { UpdateTransport } from '../config/constants'
import { dAppKit } from '../config/dapp-kit'
import SmartObjectProvider from '../entity/SmartObjectProvider'
import NotificationProvider from '../notifications/NotificationProvider'
import VaultProvider from '../wallet/VaultProvider'

/**
 * EveFrontierProvider wraps the application with all necessary providers
 * for the EVE Frontier dApp kit.
 *
 * Provider hierarchy:
 * 1. QueryClientProvider - React Query for async state management
 * 2. DAppKitProvider - Sui blockchain client
 * 3. VaultProvider - Eve-specific wallet configuration  (from @evefrontier/dapp-kit)
 * 4. SmartObjectProvider - Smart object data via GraphQL
 * 5. NotificationProvider - User notifications
 * @category Providers
 */
const EveFrontierProvider = ({
  children,
  queryClient,
  updateTransport,
  autoConnect = false,
}: {
  children: ReactNode
  queryClient: QueryClient
  /** How the selected entity is kept up to date; see SmartObjectProvider */
  updateTransport?: UpdateTransport
  /**
   * Connect the in-game EVE Frontier Client Wallet on load, including a first
   * visit, unless the user disconnected on purpose. EVE Vault is never
   * connected on a first visit. Off by default: only a previous session is
   * restored.
   */
  autoConnect?: boolean
}) => {
  return (
    <QueryClientProvider client={queryClient}>
      <DAppKitProvider dAppKit={dAppKit}>
        <VaultProvider autoConnect={autoConnect}>
          <SmartObjectProvider
            {...(updateTransport !== undefined ? { updateTransport } : {})}
          >
            <NotificationProvider>{children}</NotificationProvider>
          </SmartObjectProvider>
        </VaultProvider>
      </DAppKitProvider>
    </QueryClientProvider>
  )
}

export default EveFrontierProvider
