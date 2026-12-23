import { fromBase64, toBase64 } from '@mysten/sui/utils'
import {
  getWallets,
  type StandardConnectFeature,
  type StandardConnectMethod,
  type StandardDisconnectFeature,
  type StandardDisconnectMethod,
  type StandardEventsFeature,
  type StandardEventsListeners,
  type StandardEventsOnMethod,
  SUI_CHAINS,
  type SuiSignAndExecuteTransactionFeature,
  type SuiSignAndExecuteTransactionMethod,
  type SuiSignPersonalMessageFeature,
  type SuiSignPersonalMessageMethod,
  type SuiSignTransactionFeature,
  type SuiSignTransactionMethod,
  type Wallet,
  type WalletAccount,
} from '@mysten/wallet-standard'
import { decodeJwtSession } from '@mysten/window-wallet-core'
import { getVaultWebOrigin } from '../config/constants'
import { resolveTenantFromSearch } from '../datahub/datahub'
import { DappError, DappErrorCode } from './errors'
import { SupportedWallets } from './types'
import { EVE_VAULT_ICON } from './vaultIcon'
import { requestVault, type VaultRequestPayload } from './vaultRequest'

const ACCOUNT_FEATURES = [
  'sui:signPersonalMessage',
  'sui:signTransaction',
  'sui:signAndExecuteTransaction',
] as const

/** Features of {@link EveVaultWebWallet}. @category Wallet */
export type EveVaultWebWalletFeatures = StandardConnectFeature &
  StandardDisconnectFeature &
  StandardEventsFeature &
  SuiSignPersonalMessageFeature &
  SuiSignTransactionFeature &
  SuiSignAndExecuteTransactionFeature

const readStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const writeStorage = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Storage unavailable: the session lasts until the page reloads
  }
}

/** The accounts in a connect session; none once it has expired. */
function accountsFromSession(session: string | null): WalletAccount[] {
  if (!session) return []
  try {
    const { exp, payload } = decodeJwtSession(session)
    if (exp * 1000 <= Date.now()) return []
    return payload.accounts.map((account) => ({
      address: account.address,
      publicKey: fromBase64(account.publicKey),
      chains: SUI_CHAINS.filter((chain) => account.chains?.includes(chain)),
      features: ACCOUNT_FEATURES,
    }))
  } catch {
    return []
  }
}

/**
 * EVE Vault on the web, as a Wallet Standard wallet: each request opens the
 * vault's `/dapp-request` popup. For players without the EVE Vault extension,
 * phones included.
 *
 * It connects, signs personal messages, and signs or executes transactions,
 * whose gas the player pays. It can't send sponsored transactions. A vault that
 * doesn't sign transactions yet refuses them with `unsupported`.
 *
 * The connect reply's session token is kept in memory, and in `localStorage`
 * (per vault origin) where it can be, and sent back with each signing request.
 * Once it expires, the wallet disconnects. The dApp can't verify it:
 * the vault's own record of connected sites decides what a site may ask for.
 * @category Wallet
 */
export class EveVaultWebWallet implements Wallet {
  readonly version = '1.0.0' as const
  readonly name = SupportedWallets.EVE_VAULT_WEB
  readonly icon = EVE_VAULT_ICON
  readonly chains = SUI_CHAINS

  readonly #origin: string
  readonly #appName: string
  readonly #sessionKey: string
  readonly #listeners = new Set<StandardEventsListeners['change']>()
  #session: string | null
  #accounts: WalletAccount[]

  /**
   * @param options.origin - The vault web app's origin
   * @param options.appName - This dApp's name, shown in the popup
   */
  constructor({ origin, appName }: { origin: string; appName: string }) {
    this.#origin = new URL(origin).origin
    this.#appName = appName
    this.#sessionKey = `evevault:web-session:${this.#origin}`
    const stored = readStorage(this.#sessionKey)
    this.#accounts = accountsFromSession(stored)
    this.#session = this.#accounts.length > 0 ? stored : null
  }

  get accounts() {
    return this.#accounts
  }

  get features(): EveVaultWebWalletFeatures {
    return {
      'standard:connect': { version: '1.0.0', connect: this.#connect },
      'standard:disconnect': { version: '1.0.0', disconnect: this.#disconnect },
      'standard:events': { version: '1.0.0', on: this.#on },
      'sui:signPersonalMessage': {
        version: '1.1.0',
        signPersonalMessage: this.#signPersonalMessage,
      },
      'sui:signTransaction': {
        version: '2.0.0',
        signTransaction: this.#signTransaction,
      },
      'sui:signAndExecuteTransaction': {
        version: '2.0.0',
        signAndExecuteTransaction: this.#signAndExecuteTransaction,
      },
    }
  }

  /** Keeps the session in memory, and in `localStorage` where it can. */
  #setSession(session: string | null) {
    this.#session = session
    writeStorage(this.#sessionKey, session)
    this.#accounts = accountsFromSession(session)
    for (const listener of this.#listeners) {
      listener({ accounts: this.#accounts })
    }
  }

  /** The session, or `null` once it has expired, which also disconnects. */
  #liveSession(): string | null {
    if (this.#session && accountsFromSession(this.#session).length === 0) {
      this.#setSession(null)
    }
    return this.#session
  }

  #connect: StandardConnectMethod = async (input) => {
    if (input?.silent) {
      this.#liveSession()
      return { accounts: this.#accounts }
    }
    const { session } = await requestVault<{ session?: unknown }>({
      vaultOrigin: this.#origin,
      appName: this.#appName,
      payload: { type: 'connect' },
    })
    if (typeof session !== 'string') {
      throw new DappError(
        DappErrorCode.INTERNAL_ERROR,
        'EVE Vault replied without a session.',
      )
    }
    this.#setSession(session)
    return { accounts: this.#accounts }
  }

  #disconnect: StandardDisconnectMethod = async () => {
    this.#setSession(null)
  }

  #on: StandardEventsOnMethod = (event, listener) => {
    if (event !== 'change') return () => {}
    const change = listener as StandardEventsListeners['change']
    this.#listeners.add(change)
    return () => this.#listeners.delete(change)
  }

  /** Sends a signing request for `account`, with the session it needs. */
  async #requestSignature<T>(
    { account, chain }: { account: WalletAccount; chain: string | undefined },
    payload: (signing: {
      chain: string
      address: string
      session: string
    }) => VaultRequestPayload | (() => Promise<VaultRequestPayload>),
  ): Promise<T> {
    const session = this.#liveSession()
    if (!session) {
      throw new DappError(
        DappErrorCode.NOT_CONNECTED,
        'Connect EVE Vault before asking for a signature.',
      )
    }
    const signChain = chain ?? account.chains[0]
    if (!signChain) {
      throw new DappError(
        DappErrorCode.INVALID_REQUEST,
        'The account has no chain to sign on.',
      )
    }
    try {
      return await requestVault<T>({
        vaultOrigin: this.#origin,
        appName: this.#appName,
        payload: payload({
          chain: signChain,
          address: account.address,
          session,
        }),
      })
    } catch (error) {
      // The vault no longer counts this site as connected: disconnect here
      // too, unless a newer connect has replaced the session meanwhile
      if (
        error instanceof DappError &&
        error.code === DappErrorCode.NOT_CONNECTED &&
        this.#session === session
      ) {
        this.#setSession(null)
      }
      throw error
    }
  }

  #signPersonalMessage: SuiSignPersonalMessageMethod = async ({
    message,
    account,
    chain,
  }) => {
    const { bytes, signature } = await this.#requestSignature<{
      bytes: string
      signature: string
    }>({ account, chain }, (signing) => ({
      type: 'sign-personal-message',
      message: toBase64(message),
      ...signing,
    }))
    return { bytes, signature }
  }

  #signTransaction: SuiSignTransactionMethod = async ({
    transaction,
    account,
    chain,
  }) => {
    const { bytes, signature } = await this.#requestSignature<{
      bytes: string
      signature: string
    }>({ account, chain }, (signing) => async () => ({
      type: 'sign-transaction',
      transaction: await transaction.toJSON(),
      ...signing,
    }))
    return { bytes, signature }
  }

  #signAndExecuteTransaction: SuiSignAndExecuteTransactionMethod = async ({
    transaction,
    account,
    chain,
  }) => {
    const { bytes, signature, digest, effects } = await this.#requestSignature<{
      bytes: string
      signature: string
      digest: string
      effects: string
    }>({ account, chain }, (signing) => async () => ({
      type: 'sign-and-execute-transaction',
      transaction: await transaction.toJSON(),
      ...signing,
    }))
    return { bytes, signature, digest, effects }
  }
}

/**
 * Registers {@link EveVaultWebWallet} with the Wallet Standard. dApps built on
 * `@evefrontier/dapp-kit` already have it; call this to add it to a dApp that
 * isn't.
 *
 * The popup only shows a request once the page that opened it answers its
 * origin handshake, which this wallet does. A dApp talking to the popup
 * through `@mysten/window-wallet-core` instead must answer it itself: see the
 * README's "EVE Vault on the web" section.
 *
 * @param options.origin - Vault web app origin; defaults to the vault of the
 *   page's `?tenant=` (see {@link getVaultWebOrigin})
 * @param options.appName - Name shown in the popup; defaults to the page title
 * @throws If no vault origin is given and none can be resolved
 * @category Wallet
 */
export function registerEveVaultWebWallet({
  origin,
  appName,
}: {
  origin?: string
  appName?: string
} = {}): {
  wallet: EveVaultWebWallet
  unregister: () => void
} {
  const wallet = new EveVaultWebWallet({
    origin:
      origin ??
      getVaultWebOrigin(resolveTenantFromSearch(window.location.search)),
    appName: appName ?? document.title,
  })
  return { wallet, unregister: getWallets().register(wallet) }
}
