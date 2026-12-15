import { SupportedWallets } from '../types/contexts'

/**
 * The wallet `handleConnect` connects: the in-game EVE Frontier Client Wallet
 * or EVE Vault. Other Sui wallets are not supported and are never picked.
 * `undefined` when neither is installed; the provider then opens the EVE
 * Vault download page instead of connecting.
 * @category Utilities - Connection
 */
export const pickConnectWallet = <W extends { name: string }>(
  wallets: readonly W[],
): W | undefined =>
  wallets.find(
    (wallet) =>
      wallet.name.includes(SupportedWallets.EVE_FRONTIER_CLIENT_WALLET) ||
      wallet.name.includes(SupportedWallets.EVE_VAULT),
  )
