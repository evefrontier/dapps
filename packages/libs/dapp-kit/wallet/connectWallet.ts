import { SupportedWallets } from './types'

const isInstalledEveWallet = (name: string) =>
  name !== SupportedWallets.EVE_VAULT_WEB &&
  (name.includes(SupportedWallets.EVE_FRONTIER_CLIENT_WALLET) ||
    name.includes(SupportedWallets.EVE_VAULT))

/**
 * The wallet `handleConnect` connects: the in-game EVE Frontier Client Wallet
 * or the EVE Vault extension, and otherwise EVE Vault's web wallet. Other Sui
 * wallets are not supported and are never picked. `undefined` when none is
 * registered; the provider then opens the EVE Vault download page instead of
 * connecting.
 * @category Utilities - Connection
 */
export const pickConnectWallet = <W extends { name: string }>(
  wallets: readonly W[],
): W | undefined =>
  wallets.find((wallet) => isInstalledEveWallet(wallet.name)) ??
  wallets.find((wallet) => wallet.name === SupportedWallets.EVE_VAULT_WEB)
