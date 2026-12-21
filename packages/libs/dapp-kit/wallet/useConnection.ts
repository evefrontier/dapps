import { useContext } from 'react'
import type { VaultContextType } from './types'
import { VaultContext } from './VaultProvider'

/**
 * Hook for managing wallet connection state in EVE Frontier dApps.
 *
 * Provides access to wallet connection status, current account information,
 * and methods to connect/disconnect wallets. Automatically detects EVE Vault
 * wallet availability.
 *
 * @category Hooks - Connection
 * @returns Object containing wallet state and connection methods:
 *   - `currentAccount` - The currently connected wallet account (or null)
 *   - `walletAddress` - The connected wallet's address string
 *   - `isConnected` - Boolean indicating connection status
 *   - `isConnecting` - Boolean, true while a connect or a restore of the
 *     previous session is in progress (including the automatic one on load)
 *   - `hasEveVault` - Boolean, true when the in-game EVE Frontier Client
 *     Wallet, the EVE Vault extension or EVE Vault's web wallet is available.
 *     The web wallet is registered on every tier with a vault, so this is
 *     false only where none is (e.g. `dev`)
 *   - `connectError` - Why the last connect failed (a `DappError` from EVE
 *     Vault carries a `code`), or `null`
 *   - `handleConnect` - Connects the client wallet or the EVE Vault extension,
 *     otherwise EVE Vault's web wallet; with none available, opens the EVE
 *     Vault download page instead
 *   - `handleDisconnect` - Function to disconnect the wallet
 * @throws {Error} If used outside of `EveFrontierProvider`
 *
 * @example Basic usage
 * ```tsx
 * import { useConnection } from '@evefrontier/dapp-kit';
 *
 * const WalletButton = () => {
 *   const { isConnected, walletAddress, handleConnect, handleDisconnect } = useConnection();
 *
 *   if (isConnected) {
 *     return (
 *       <div>
 *         <p>Connected: {walletAddress}</p>
 *         <button onClick={handleDisconnect}>Disconnect</button>
 *       </div>
 *     );
 *   }
 *
 *   return <button onClick={handleConnect}>Connect Wallet</button>;
 * };
 * ```
 *
 * @example Check for EVE Vault
 * Keep the button enabled either way: without EVE Vault, `handleConnect`
 * opens its download page, so only the label needs to change.
 * ```tsx
 * const { hasEveVault, connectError, handleConnect } = useConnection();
 *
 * return (
 *   <>
 *     <button onClick={handleConnect}>
 *       {hasEveVault ? 'Connect EVE Vault' : 'Install EVE Vault'}
 *     </button>
 *     {connectError && <p>{connectError.message}</p>}
 *   </>
 * );
 * ```
 */
export function useConnection(): VaultContextType {
  const context = useContext(VaultContext)
  if (!context) {
    throw new Error('useConnection must be used within an EveFrontierProvider')
  }
  return context
}
