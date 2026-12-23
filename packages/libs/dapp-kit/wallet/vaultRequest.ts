import { DappError, DappErrorCode, toDappError } from './errors'

/** The popup's hello, sent to the window that opened it. @internal */
export const VAULT_HELLO_TYPE = 'evevault:hello'
/** The answer to {@link VAULT_HELLO_TYPE}. @internal */
export const VAULT_HELLO_ACK_TYPE = 'evevault:hello-ack'

/** A request the EVE Vault web popup accepts. @internal */
export type VaultRequestPayload =
  | { type: 'connect' }
  | {
      type: 'sign-personal-message'
      chain: string
      /** Base64 */
      message: string
      address: string
      session: string
    }
  | {
      type: 'sign-transaction' | 'sign-and-execute-transaction'
      chain: string
      /** The transaction's JSON */
      transaction: string
      address: string
      session: string
    }

/** The window calls this module makes; `window` outside tests. @internal */
export type VaultRequestWindow = Pick<
  Window,
  'open' | 'addEventListener' | 'removeEventListener'
> & { location: Pick<Location, 'href'> }

/** A message from the popup: a hello or the reply. Nothing in it is checked yet. */
type PopupMessage = {
  type?: unknown
  requestId?: unknown
  nonce?: unknown
  source?: unknown
  id?: unknown
  payload?: { type?: unknown; data?: unknown; reason?: unknown } | null
}

const isObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null

// btoa only takes Latin-1, so other characters (in a page title, say) are
// sent as JSON escapes, which the popup's JSON.parse turns back.
const toBase64Json = (value: unknown) =>
  btoa(
    JSON.stringify(value).replace(
      /[\u0080-\uffff]/g,
      (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
    ),
  )

/**
 * Sends one request to the EVE Vault web popup and waits for its reply.
 *
 * Speaks Mysten's window-wallet protocol (`@mysten/window-wallet-core` 0.4.1),
 * built here rather than through `DappPostMessageChannel`, which keeps the
 * request id to itself: answering the popup's origin handshake needs it.
 *
 * The handshake: before showing a request, the popup posts
 * `{ type: 'evevault:hello', requestId, nonce }` to the window that opened it,
 * addressed to the site named in the request. Every hello from this popup, at
 * the vault origin, for this request is answered with
 * `{ type: 'evevault:hello-ack', requestId, nonce }`, until the request
 * settles: the popup says hello again after a login redirect. A popup with no
 * answer within 10 seconds refuses with `invalid_request`.
 *
 * Opens the popup before anything else, so call it straight from a click. A
 * payload that takes time to prepare is passed as a function, which runs once
 * the popup is open; if it fails, the popup closes and its error is thrown.
 * Otherwise rejects with a {@link DappError}.
 * @internal
 */
export function requestVault<T>(
  {
    vaultOrigin,
    appName,
    payload,
  }: {
    vaultOrigin: string
    appName: string
    payload: VaultRequestPayload | (() => Promise<VaultRequestPayload>)
  },
  win: VaultRequestWindow = window,
): Promise<T> {
  const popup = win.open('about:blank', '_blank')
  if (!popup) {
    return Promise.reject(
      new DappError(
        DappErrorCode.INTERNAL_ERROR,
        'The browser blocked the EVE Vault window. Allow pop-ups for this site and try again.',
      ),
    )
  }
  const requestId = crypto.randomUUID()

  return new Promise<T>((resolve, reject) => {
    let settled = false
    // The popup has a transaction to submit: closed without a reply, it may
    // have been submitted already.
    let mayExecute = false

    const settle = (finish: () => void) => {
      settled = true
      clearInterval(closedCheck)
      win.removeEventListener('message', onMessage)
      finish()
    }

    const onMessage = (event: MessageEvent) => {
      if (
        event.source !== popup ||
        event.origin !== vaultOrigin ||
        !isObject(event.data)
      ) {
        return
      }
      const data: PopupMessage = event.data

      if (data.type === VAULT_HELLO_TYPE) {
        if (data.requestId !== requestId) return
        popup.postMessage(
          { type: VAULT_HELLO_ACK_TYPE, requestId, nonce: data.nonce },
          vaultOrigin,
        )
        return
      }

      if (
        data.source !== 'web-wallet-channel' ||
        data.id !== requestId ||
        !isObject(data.payload)
      ) {
        return
      }
      const reply = data.payload
      if (reply.type === 'resolve') {
        settle(() => resolve(reply.data as T))
      } else if (reply.type === 'reject') {
        const reason =
          typeof reply.reason === 'string' ? reply.reason : undefined
        settle(() => reject(toDappError(reason)))
      }
    }

    const closedCheck = setInterval(() => {
      if (!popup.closed) return
      settle(() =>
        reject(
          mayExecute
            ? new DappError(
                DappErrorCode.OUTCOME_UNKNOWN,
                'The EVE Vault window was closed before it replied. The transaction may have run: check before retrying.',
              )
            : new DappError(
                DappErrorCode.USER_REJECTED,
                'The EVE Vault window was closed.',
              ),
        ),
      )
    }, 1000)

    win.addEventListener('message', onMessage)

    const send = (ready: VaultRequestPayload) => {
      const request = {
        version: '1',
        requestId,
        appUrl: win.location.href.split('#')[0],
        appName,
        payload: ready,
      }
      mayExecute = ready.type === 'sign-and-execute-transaction'
      popup.location.assign(
        `${vaultOrigin}/dapp-request#${encodeURIComponent(toBase64Json(request))}`,
      )
    }

    if (typeof payload !== 'function') {
      send(payload)
      return
    }
    payload()
      .then((ready) => {
        // Closed while the payload was being prepared: `closedCheck` rejects,
        // if it hasn't yet
        if (!settled && !popup.closed) send(ready)
      })
      .catch((error: unknown) => {
        if (settled) return
        popup.close()
        settle(() => reject(error))
      })
  })
}
