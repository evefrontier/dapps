import { WalletPostMessageChannel } from '@mysten/window-wallet-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DappError, DappErrorCode } from '../errors'
import {
  requestVault,
  VAULT_HELLO_ACK_TYPE,
  VAULT_HELLO_TYPE,
  type VaultRequestPayload,
  type VaultRequestWindow,
} from '../vaultRequest'

const VAULT = 'https://test.evevault.evefrontier.com'
const APP_URL = 'https://dapp.example/assembly?tenant=tetra'

type FakePopup = {
  closed: boolean
  close: ReturnType<typeof vi.fn>
  postMessage: ReturnType<typeof vi.fn>
  location: { assign: ReturnType<typeof vi.fn> }
}

function setup({ blocked = false } = {}) {
  const popup: FakePopup = {
    closed: false,
    close: vi.fn(),
    postMessage: vi.fn(),
    location: { assign: vi.fn() },
  }
  const target = new EventTarget()
  const win = {
    open: vi.fn(() => (blocked ? null : popup)),
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: vi.fn(target.removeEventListener.bind(target)),
    location: { href: `${APP_URL}#section` },
  } as unknown as VaultRequestWindow

  const post = (
    data: unknown,
    { source = popup as unknown, origin = VAULT } = {},
  ) =>
    target.dispatchEvent(
      Object.assign(new Event('message'), { data, source, origin }),
    )

  const sentRequest = () => {
    const url = String(popup.location.assign.mock.calls[0]?.[0])
    const [base, hash] = url.split('#')
    return { base, data: JSON.parse(atob(decodeURIComponent(hash ?? ''))) }
  }

  return { popup, win, post, sentRequest }
}

const start = (win: VaultRequestWindow, appName = 'Assembly') =>
  requestVault<{ type: string; session?: string }>(
    { vaultOrigin: VAULT, appName, payload: { type: 'connect' } },
    win,
  )

describe('requestVault', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("sends Mysten's request shape to the vault's dapp-request page", () => {
    const { win, sentRequest } = setup()
    void start(win)

    const { base, data } = sentRequest()
    expect(base).toBe(`${VAULT}/dapp-request`)
    expect(data).toEqual({
      version: '1',
      requestId: expect.any(String),
      appUrl: APP_URL,
      appName: 'Assembly',
      payload: { type: 'connect' },
    })
  })

  it("is read by the vault's WalletPostMessageChannel, even with a non-Latin-1 name", () => {
    const { win, popup } = setup()
    void start(win, 'Assembly — Ångström')

    const hash = String(popup.location.assign.mock.calls[0]?.[0]).split('#')[1]
    // The channel insists on running in a popup.
    vi.stubGlobal('window', { opener: {} })
    const request = WalletPostMessageChannel.fromUrlHash(hash).getRequestData()
    vi.unstubAllGlobals()
    expect(request.appName).toBe('Assembly — Ångström')
    expect(request.payload).toEqual({ type: 'connect' })
  })

  it('answers every hello for this request, echoing its nonce', () => {
    const { popup, win, post, sentRequest } = setup()
    void start(win)
    const { requestId } = sentRequest().data

    post({ type: VAULT_HELLO_TYPE, requestId, nonce: 'first' })
    // After a login redirect the popup says hello again.
    post({ type: VAULT_HELLO_TYPE, requestId, nonce: 'second' })

    expect(popup.postMessage.mock.calls).toEqual([
      [{ type: VAULT_HELLO_ACK_TYPE, requestId, nonce: 'first' }, VAULT],
      [{ type: VAULT_HELLO_ACK_TYPE, requestId, nonce: 'second' }, VAULT],
    ])
  })

  it('ignores a hello from another window', () => {
    const { popup, win, post, sentRequest } = setup()
    void start(win)
    const { requestId } = sentRequest().data

    post(
      { type: VAULT_HELLO_TYPE, requestId, nonce: 'n' },
      { source: { postMessage: vi.fn() } },
    )
    expect(popup.postMessage).not.toHaveBeenCalled()
  })

  it('ignores a hello from another origin', () => {
    const { popup, win, post, sentRequest } = setup()
    void start(win)
    const { requestId } = sentRequest().data

    post(
      { type: VAULT_HELLO_TYPE, requestId, nonce: 'n' },
      { origin: 'https://evil.example' },
    )
    expect(popup.postMessage).not.toHaveBeenCalled()
  })

  it('ignores a hello for another request', () => {
    const { popup, win, post } = setup()
    void start(win)

    post({ type: VAULT_HELLO_TYPE, requestId: 'another', nonce: 'n' })
    expect(popup.postMessage).not.toHaveBeenCalled()
  })

  it("resolves with the reply's data and stops answering", async () => {
    const { popup, win, post, sentRequest } = setup()
    const result = start(win)
    const { requestId } = sentRequest().data

    post({
      source: 'web-wallet-channel',
      id: requestId,
      version: '1',
      payload: { type: 'resolve', data: { type: 'connect', session: 'jwt' } },
    })

    await expect(result).resolves.toEqual({ type: 'connect', session: 'jwt' })
    post({ type: VAULT_HELLO_TYPE, requestId, nonce: 'late' })
    expect(popup.postMessage).not.toHaveBeenCalled()
  })

  it('ignores a reply for another request', async () => {
    const { win, post } = setup()
    const result = start(win)
    let settled = false
    void result.then(() => {
      settled = true
    })

    post({
      source: 'web-wallet-channel',
      id: 'another',
      version: '1',
      payload: { type: 'resolve', data: { type: 'connect', session: 'jwt' } },
    })
    await Promise.resolve()
    expect(settled).toBe(false)
  })

  it("surfaces the popup's refusal when the handshake gets no answer", async () => {
    const { win, post, sentRequest } = setup()
    const result = start(win)
    const { requestId } = sentRequest().data

    post({
      source: 'web-wallet-channel',
      id: requestId,
      version: '1',
      payload: {
        type: 'reject',
        reason:
          'invalid_request: The site did not confirm it sent this request.',
      },
    })

    const error = await result.catch((e: unknown) => e)
    expect(error).toBeInstanceOf(DappError)
    expect(error).toMatchObject({
      code: DappErrorCode.INVALID_REQUEST,
      message: 'The site did not confirm it sent this request.',
    })
  })

  it('rejects with user_rejected and stops listening when the popup closes', async () => {
    const { popup, win } = setup()
    const result = start(win)

    popup.closed = true
    vi.advanceTimersByTime(1000)

    await expect(result).rejects.toMatchObject({
      code: DappErrorCode.USER_REJECTED,
    })
    expect(win.removeEventListener).toHaveBeenCalledWith(
      'message',
      expect.any(Function),
    )
  })

  describe('with a transaction', () => {
    const transaction = (
      type: 'sign-transaction' | 'sign-and-execute-transaction',
    ): VaultRequestPayload => ({
      type,
      chain: 'sui:testnet',
      transaction: '{"version":2}',
      address: '0x1',
      session: 'jwt',
    })
    const startWith = (
      win: VaultRequestWindow,
      payload: VaultRequestPayload | (() => Promise<VaultRequestPayload>),
    ) => requestVault({ vaultOrigin: VAULT, appName: 'Assembly', payload }, win)

    it('opens the popup first and sends the payload once it is ready', async () => {
      const { popup, win, sentRequest } = setup()
      const payload = transaction('sign-transaction')
      void startWith(win, async () => payload)

      expect(win.open).toHaveBeenCalledTimes(1)
      expect(popup.location.assign).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(0)
      expect(sentRequest().data.payload).toEqual(payload)
    })

    it("is read by the vault's WalletPostMessageChannel", () => {
      const { win, popup } = setup()
      const payload = transaction('sign-and-execute-transaction')
      void startWith(win, payload)

      const hash = String(popup.location.assign.mock.calls[0]?.[0]).split(
        '#',
      )[1]
      vi.stubGlobal('window', { opener: {} })
      const request =
        WalletPostMessageChannel.fromUrlHash(hash).getRequestData()
      vi.unstubAllGlobals()
      expect(request.payload).toEqual(payload)
    })

    it('closes the popup and rejects when the payload fails', async () => {
      const { popup, win } = setup()
      const failure = new Error('cannot build')
      await expect(startWith(win, () => Promise.reject(failure))).rejects.toBe(
        failure,
      )
      expect(popup.close).toHaveBeenCalled()
      expect(popup.location.assign).not.toHaveBeenCalled()
    })

    it('sends nothing when the popup closes before the payload is ready', async () => {
      const { popup, win } = setup()
      let ready = (_: VaultRequestPayload) => {}
      const result = startWith(
        win,
        () =>
          new Promise((resolve) => {
            ready = resolve
          }),
      )
      popup.closed = true
      vi.advanceTimersByTime(1000)
      await expect(result).rejects.toMatchObject({
        code: DappErrorCode.USER_REJECTED,
      })

      ready(transaction('sign-and-execute-transaction'))
      await vi.advanceTimersByTimeAsync(0)
      expect(popup.location.assign).not.toHaveBeenCalled()
    })

    it('sends nothing when the payload is ready before the closed popup is noticed', async () => {
      const { popup, win } = setup()
      const result = startWith(win, async () =>
        transaction('sign-and-execute-transaction'),
      )
      const rejected = expect(result).rejects.toMatchObject({
        code: DappErrorCode.USER_REJECTED,
      })

      popup.closed = true
      await vi.advanceTimersByTimeAsync(1000)
      await rejected
      expect(popup.location.assign).not.toHaveBeenCalled()
    })

    it.each([
      ['sign-transaction', DappErrorCode.USER_REJECTED],
      ['sign-and-execute-transaction', DappErrorCode.OUTCOME_UNKNOWN],
    ] as const)(
      'closing the popup during %s rejects with %s',
      async (type, code) => {
        const { popup, win } = setup()
        const result = startWith(win, transaction(type))

        popup.closed = true
        vi.advanceTimersByTime(1000)
        await expect(result).rejects.toMatchObject({ code })
      },
    )
  })

  it('rejects when the browser blocks the popup', async () => {
    const { win } = setup({ blocked: true })
    await expect(start(win)).rejects.toMatchObject({
      code: DappErrorCode.INTERNAL_ERROR,
    })
  })
})
