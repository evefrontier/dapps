import { createDAppKit } from '@mysten/dapp-kit-react'
import { SuiGrpcClient } from '@mysten/sui/grpc'

import { createLogger } from '../core/logger'
import { registerEveVaultWebWallet } from '../wallet/webWallet'
import { SUI_GRPC_URLS } from './constants'

const log = createLogger()

type SupportedNetwork = keyof typeof SUI_GRPC_URLS
const SUPPORTED_NETWORKS = Object.keys(SUI_GRPC_URLS) as SupportedNetwork[]

/**
 * DApp Kit instance for Sui wallet and network.
 *
 * Mysten's Slush web wallet is not registered (`slushWalletConfig: null`):
 * by default `createDAppKit` adds it, and Connect would then open a Slush
 * request whenever EVE Vault is not installed. EVE Vault's web wallet
 * ({@link EveVaultWebWallet}) is registered instead, for players without the
 * extension.
 * @category Config
 */
export const dAppKit = createDAppKit({
  networks: SUPPORTED_NETWORKS,
  slushWalletConfig: null,
  walletInitializers: [
    {
      id: 'eve-vault-web',
      initialize() {
        // No browser (server rendering, tests): no popup to open
        if (typeof window === 'undefined') return { unregister: () => {} }
        try {
          return { unregister: registerEveVaultWebWallet().unregister }
        } catch (error) {
          log.warn('[DappKit] EVE Vault web wallet not registered:', error)
          return { unregister: () => {} }
        }
      },
    },
  ],
  createClient(network) {
    return new SuiGrpcClient({
      network,
      baseUrl: SUI_GRPC_URLS[network as keyof typeof SUI_GRPC_URLS],
    })
  },
})
