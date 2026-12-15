import { useCurrentAccount, useDAppKit } from '@mysten/dapp-kit-react'
import {
  type UseMutationOptions,
  type UseMutationResult,
  useMutation,
} from '@tanstack/react-query'
import { createLogger } from '../core/logger'
import {
  type SponsoredTransactionArgs,
  type SponsoredTransactionInput,
  type SponsoredTransactionOutput,
  supportsSponsoredTransaction,
} from './features'
import { SponsoredTransactionActions } from './sponsoredTransaction'
import { getSponsoredTransactionFeature } from './utils'

const log = createLogger()

/** Wallet-like shape from dApp Kit (UiWallet or connection store). */
type ResolvableWallet = {
  features: unknown
  name?: string
  version?: string
  [key: string]: unknown
}

// ============================================================================
// Error Types
// ============================================================================

/**
 * Error thrown when the connected wallet doesn't support EVE Frontier sponsored transactions.
 *
 * This occurs when the wallet doesn't implement the `evefrontier:sponsoredTransaction` feature,
 * as EVE Vault does.
 *
 * @category Errors
 */
export class WalletSponsoredTransactionNotSupportedError extends Error {
  constructor(walletName?: string) {
    super(
      walletName
        ? `Wallet "${walletName}" does not support sponsored transactions`
        : 'Connected wallet does not support sponsored transactions',
    )
    this.name = 'WalletSponsoredTransactionNotSupportedError'
  }
}

/**
 * Error thrown when attempting a sponsored transaction without a connected wallet.
 *
 * @category Errors
 */
export class WalletNotConnectedError extends Error {
  constructor() {
    super('No wallet connected')
    this.name = 'WalletNotConnectedError'
  }
}

/**
 * Error thrown when no account is selected in the connected wallet.
 *
 * @category Errors
 */
export class WalletNoAccountSelectedError extends Error {
  constructor() {
    super('No account selected in wallet')
    this.name = 'WalletNoAccountSelectedError'
  }
}

// ============================================================================
// Retry helpers (502 Bad Gateway)
// ============================================================================

const DEFAULT_MAX_RETRIES = 2
const DEFAULT_RETRY_DELAY_MS = 1500

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Returns true if the error indicates a 502 (or similar transient server error)
 * where retrying the same payload is safe.
 */
function isRetryableSponsorError(error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase()
    if (msg.includes('502') || msg.includes('bad gateway')) return true
  }
  const withResponse = error as { response?: { status?: number } }
  if (withResponse?.response?.status === 502) return true
  return false
}

// ============================================================================
// Hook Types
// ============================================================================

/**
 * Error union type for {@link useSponsoredTransaction} mutation failures.
 *
 * @category Hooks - Sponsored Transaction
 */
export type UseSponsoredTransactionError =
  | WalletSponsoredTransactionNotSupportedError
  | WalletNotConnectedError
  | WalletNoAccountSelectedError
  | Error

/**
 * Arguments passed to {@link useSponsoredTransaction} mutate/mutateAsync: a
 * {@link SponsoredTransactionInput}, plus the optional `account` and `tenant`.
 *
 * @category Hooks - Sponsored Transaction
 */
export type UseSponsoredTransactionArgs = SponsoredTransactionArgs

/**
 * React Query mutation options for {@link useSponsoredTransaction}.
 *
 * @category Hooks - Sponsored Transaction
 */
export type UseSponsoredTransactionMutationOptions = Omit<
  UseMutationOptions<
    SponsoredTransactionOutput,
    UseSponsoredTransactionError,
    UseSponsoredTransactionArgs
  >,
  'mutationFn'
>

// ============================================================================
// Mutation steps
// ============================================================================

type SponsoredTransactionSigner = NonNullable<
  ReturnType<typeof getSponsoredTransactionFeature>
>

/** Resolves the connected wallet at call time from the dApp Kit connection store. */
function getConnectedWallet(
  dAppKit: ReturnType<typeof useDAppKit>,
): ResolvableWallet {
  const connection =
    typeof dAppKit.stores?.$connection?.get === 'function'
      ? (dAppKit.stores.$connection.get() as { wallet?: ResolvableWallet })
      : null
  const wallet = connection?.wallet ?? null

  if (!wallet) {
    throw new WalletNotConnectedError()
  }
  return wallet
}

/** Returns the wallet's sponsored transaction signer, or throws if it has none. */
function getSponsoredSigner(
  wallet: ResolvableWallet,
): SponsoredTransactionSigner {
  if (!supportsSponsoredTransaction(wallet.features)) {
    throw new WalletSponsoredTransactionNotSupportedError(wallet.name)
  }

  const signSponsoredTransaction = getSponsoredTransactionFeature(
    wallet as unknown as Parameters<typeof getSponsoredTransactionFeature>[0],
  )
  if (!signSponsoredTransaction) {
    throw new WalletSponsoredTransactionNotSupportedError(wallet.name)
  }
  return signSponsoredTransaction
}

/** Actions that act on a manifest, not an entity, so carry no `entityId`. */
const NO_ENTITY_ACTIONS: ReadonlySet<unknown> = new Set([
  SponsoredTransactionActions.MANIFEST_CREATE,
  SponsoredTransactionActions.MANIFEST_ADD_CHARACTERS,
  SponsoredTransactionActions.MANIFEST_REMOVE_CHARACTERS,
])

/** Strips hook-only fields (account, tenant) and returns the wire payload. */
function buildSponsoredPayload(
  args: UseSponsoredTransactionArgs,
): SponsoredTransactionInput {
  const { account: _account, tenant: _tenant, ...payload } = args
  // Create and the character changes on a manifest have no entity
  const entityId = (payload as { entityId?: unknown }).entityId
  if (
    !NO_ENTITY_ACTIONS.has(payload.txAction) &&
    (typeof entityId !== 'string' || !/^\d+$/.test(entityId))
  ) {
    throw new Error(
      `entityId must be a uint64 decimal string; got "${String(entityId)}"`,
    )
  }
  return payload as SponsoredTransactionInput
}

/** Signs and submits the payload, retrying transient (502) gateway errors. */
async function signWithRetries(
  signSponsoredTransaction: SponsoredTransactionSigner,
  payload: SponsoredTransactionInput,
): Promise<SponsoredTransactionOutput> {
  let lastError: unknown
  const maxAttempts = DEFAULT_MAX_RETRIES + 1
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await signSponsoredTransaction(payload)
    } catch (e) {
      lastError = e
      const canRetry = attempt < maxAttempts && isRetryableSponsorError(e)
      if (!canRetry) throw e
      await delay(DEFAULT_RETRY_DELAY_MS)
    }
  }
  throw lastError
}

// ============================================================================
// Hook Implementation
// ============================================================================

/**
 * Hook for executing gas-sponsored transactions via EVE Frontier.
 *
 * This mutation hook enables dApps to send transactions where gas fees are paid
 * by the EVE Frontier backend service, eliminating the need for users to have SUI
 * tokens for gas. The wallet must support the `evefrontier:sponsoredTransaction` feature
 * (EVE Vault does).
 *
 * Transient server errors (e.g. 502 Bad Gateway) are retried automatically with the same
 * payload a limited number of times with a delay between attempts.
 *
 * The hook automatically uses the currently connected wallet and account (unless overridden)
 * and handles wallet feature detection and validation.
 *
 * **Input** (passed to `mutate` / `mutateAsync`):
 * - `txAction` (required) – The sponsored action to run, a {@link SponsoredTransactionActions} value.
 *   Each action takes its own fields:
 *
 * | `txAction`                   | Fields                       |
 * | ---------------------------- | ---------------------------- |
 * | `UPDATE_METADATA`            | `entityId`, `metadata`       |
 * | `SET_POWER_GRID`             | `entityId`, `on`             |
 * | `MANIFEST_CREATE`            | `name`                       |
 * | `MANIFEST_ATTACH`            | `entityId`, `manifestId`     |
 * | `MANIFEST_DETACH`            | `entityId`                   |
 * | `MANIFEST_ADD_CHARACTERS`    | `manifestId`, `characterIds` |
 * | `MANIFEST_REMOVE_CHARACTERS` | `manifestId`, `characterIds` |
 *
 * - `entityId` – In-game entity id (`EntityKey.id`), uint64 decimal string.
 * - `metadata` – `{ name, description, url }`. All three are required; send `''` to clear one.
 * - `on` – `true` to switch the power grid on, `false` to switch it off.
 * - `name` – Name of the new manifest: non-empty, at most 64 UTF-8 bytes. The signer becomes its
 *   author; the new manifest's id is in the `ManifestCreated` event of the executed transaction.
 * - `manifestId` – Object id of the manifest (0x-prefixed Sui address).
 * - `characterIds` – Characters to add or remove, by in-game item id (positive uint32).
 * - `tenant` (optional) – Not sent in the wire payload; reserved for future use.
 * - `account` (optional) – Signer address. If omitted, the currently connected wallet account is used.
 *
 * **Output** (on success, in `data` or resolved from `mutateAsync`):
 * - `digest` (required) – Transaction digest.
 * - `executionStatus` (required) – On-chain execution status reported by the gateway (e.g. `"success"`).
 * - `executionErrorMessage` (optional) – Error message when the on-chain execution failed; absent on success.
 *
 * @category Hooks - Sponsored Transaction
 * @param options - React Query mutation options (optional)
 * @returns React Query mutation result with:
 *   - `mutate(args, options?)` - Trigger transaction (fire-and-forget)
 *   - `mutateAsync(args)` - Trigger transaction (returns Promise<SponsoredTransactionOutput>)
 *   - `isPending` - True while the transaction is in progress
 *   - `isError` - True if the last mutation failed
 *   - `error` - Error from the last failed mutation
 *   - `data` - Last successful result (`SponsoredTransactionOutput`)
 *
 * @throws {WalletNotConnectedError} If no wallet is connected
 * @throws {WalletNoAccountSelectedError} If no account is selected
 * @throws {WalletSponsoredTransactionNotSupportedError} If wallet doesn't support sponsored transactions
 *
 * @example Set power grid on
 * ```tsx
 * import { useSponsoredTransaction, SponsoredTransactionActions, useSmartObject } from "@evefrontier/dapp-kit";
 *
 * const BringOnlineButton = () => {
 *   const { entity } = useSmartObject();
 *   const { mutateAsync: sendTx, isPending } = useSponsoredTransaction();
 *
 *   const handleBringOnline = async () => {
 *     if (!entity) return;
 *     try {
 *       const result = await sendTx({
 *         txAction: SponsoredTransactionActions.SET_POWER_GRID,
 *         entityId: entity.key.id,
 *         on: true,
 *       });
 *       console.log("Transaction digest:", result.digest);
 *     } catch (error) {
 *       console.error("Transaction failed:", error);
 *     }
 *   };
 *
 *   return (
 *     <button onClick={handleBringOnline} disabled={isPending || !entity}>
 *       {isPending ? "Processing..." : "Bring Online"}
 *     </button>
 *   );
 * };
 * ```
 *
 * @example Update metadata with callbacks
 * ```tsx
 * const { entity } = useSmartObject();
 * const { mutate: sendTx } = useSponsoredTransaction();
 *
 * sendTx(
 *   {
 *     txAction: SponsoredTransactionActions.UPDATE_METADATA,
 *     entityId: entity.key.id,
 *     metadata: { name: "My Station", description: "Forward post", url: "" },
 *   },
 *   {
 *     onSuccess: (result) => {
 *       notify({ type: Severity.Success, txHash: result.digest });
 *     },
 *     onError: (error) => {
 *       notify({ type: Severity.Error, message: error.message });
 *     },
 *   }
 * );
 * ```
 *
 * @example Add characters to a manifest
 * ```tsx
 * const { mutateAsync: sendTx } = useSponsoredTransaction();
 *
 * await sendTx({
 *   txAction: SponsoredTransactionActions.MANIFEST_ADD_CHARACTERS,
 *   manifestId: "0x5a6b...",
 *   characterIds: [3000010, 3000011],
 * });
 * ```
 *
 * @see {@link SponsoredTransactionActions} for available transaction actions
 * @see {@link SponsoredTransactionInput} for full input type
 * @see {@link SponsoredTransactionOutput} for full output type
 */
export function useSponsoredTransaction({
  mutationKey,
  ...mutationOptions
}: UseSponsoredTransactionMutationOptions = {}): UseMutationResult<
  SponsoredTransactionOutput,
  UseSponsoredTransactionError,
  UseSponsoredTransactionArgs
> {
  const dAppKit = useDAppKit()
  const currentAccount = useCurrentAccount()

  return useMutation({
    mutationKey: [
      'evefrontier',
      'sponsored-transaction',
      ...(mutationKey ?? []),
    ],
    mutationFn: async (args): Promise<SponsoredTransactionOutput> => {
      const wallet = getConnectedWallet(dAppKit)

      const signerAccount = args.account ?? currentAccount?.address
      if (!signerAccount) {
        throw new WalletNoAccountSelectedError()
      }

      const signSponsoredTransaction = getSponsoredSigner(wallet)
      const payload = buildSponsoredPayload(args)

      log.info('Sponsored Transaction Payload:', payload)

      return signWithRetries(signSponsoredTransaction, payload)
    },
    ...mutationOptions,
  })
}
