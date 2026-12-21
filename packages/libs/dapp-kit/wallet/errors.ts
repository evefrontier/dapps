/**
 * Stable error codes EVE Vault returns to dApps, from the extension and from
 * the web wallet alike. The message text alongside a code may change; the
 * codes don't. Mirrors `DappErrorCode` in EVE Vault.
 * @category Errors
 */
export enum DappErrorCode {
  /** The player declined, or closed the approval without answering. */
  USER_REJECTED = 'user_rejected',
  /** The player must unlock or set up the Vault. */
  VAULT_LOCKED = 'vault_locked',
  /** The player must log in again. */
  NOT_LOGGED_IN = 'not_logged_in',
  /** The site must connect before it asks for a signature. */
  NOT_CONNECTED = 'not_connected',
  /** The site is connected, but not on the requested chain. */
  WRONG_NETWORK = 'wrong_network',
  /** The address needs an address alias before it can sign. */
  ALIAS_REQUIRED = 'alias_required',
  /** Another request is in progress; try again later. */
  BUSY = 'busy',
  /** No answer arrived in time. */
  TIMEOUT = 'timeout',
  /** The transaction may have run; check before retrying. */
  OUTCOME_UNKNOWN = 'outcome_unknown',
  /** The dApp sent a request the Vault won't accept. */
  INVALID_REQUEST = 'invalid_request',
  /** This wallet can't do what was asked. */
  UNSUPPORTED = 'unsupported',
  /** Anything else. */
  INTERNAL_ERROR = 'internal_error',
}

const DAPP_ERROR_CODES: readonly string[] = Object.values(DappErrorCode)

/**
 * An error from EVE Vault: a message plus a stable {@link DappErrorCode}. Same
 * name and shape as the errors the EVE Vault extension throws, so a dApp can
 * check `error.code` whichever wallet is connected.
 * @category Errors
 */
export class DappError extends Error {
  readonly code: DappErrorCode

  constructor(code: DappErrorCode, message: string) {
    super(message)
    this.name = 'DappError'
    this.code = code
  }
}

/**
 * The error for a refusal from the EVE Vault web popup, whose reason reads
 * `<code>: <text>`. A reason without a known code is an internal error.
 * @internal
 */
export function toDappError(reason: string | undefined): DappError {
  const text = reason ?? 'EVE Vault refused the request.'
  const separator = text.indexOf(': ')
  const code = separator === -1 ? '' : text.slice(0, separator)
  if (!DAPP_ERROR_CODES.includes(code)) {
    return new DappError(DappErrorCode.INTERNAL_ERROR, text)
  }
  return new DappError(code as DappErrorCode, text.slice(separator + 2))
}
