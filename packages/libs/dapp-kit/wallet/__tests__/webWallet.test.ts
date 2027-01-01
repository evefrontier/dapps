import { toBase64 } from '@mysten/sui/utils'
import { createJwtSession } from '@mysten/window-wallet-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DappError, DappErrorCode } from '../errors'
import { requestVault } from '../vaultRequest'
import { EveVaultWebWallet, registerEveVaultWebWallet } from '../webWallet'

vi.mock('../vaultRequest', () => ({ requestVault: vi.fn() }))
const mockRequest = vi.mocked(requestVault)

const ORIGIN = 'https://test.evevault.evefrontier.com'
const ADDRESS = `0x${'a'.repeat(64)}`
const PUBLIC_KEY = toBase64(new Uint8Array(32).fill(1))

const makeSession = (expirationTime: string | number = '30d') =>
  createJwtSession(
    {
      accounts: [
        { address: ADDRESS, publicKey: PUBLIC_KEY, chains: ['sui:testnet'] },
      ],
    },
    {
      secretKey: new Uint8Array(32),
      expirationTime,
      issuer: ORIGIN,
      audience: 'https://dapp.example',
    },
  )

const makeWallet = () =>
  new EveVaultWebWallet({ origin: ORIGIN, appName: 'Assembly' })

const connect = (wallet: EveVaultWebWallet, silent = false) =>
  wallet.features['standard:connect'].connect({ silent })

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  })
  mockRequest.mockReset()
})

describe('EveVaultWebWallet', () => {
  it('offers message and transaction signing', () => {
    const wallet = makeWallet()
    expect(Object.keys(wallet.features).sort()).toEqual([
      'standard:connect',
      'standard:disconnect',
      'standard:events',
      'sui:signAndExecuteTransaction',
      'sui:signPersonalMessage',
      'sui:signTransaction',
    ])
    expect(wallet.name).toBe('Eve Vault Web')
  })

  it("connects with the session's account and tells listeners", async () => {
    mockRequest.mockResolvedValue({
      type: 'connect',
      session: await makeSession(),
    })
    const wallet = makeWallet()
    const onChange = vi.fn()
    wallet.features['standard:events'].on('change', onChange)

    const { accounts } = await connect(wallet)

    expect(mockRequest).toHaveBeenCalledWith({
      vaultOrigin: ORIGIN,
      appName: 'Assembly',
      payload: { type: 'connect' },
    })
    expect(accounts).toEqual([
      expect.objectContaining({
        address: ADDRESS,
        chains: ['sui:testnet'],
        features: [
          'sui:signPersonalMessage',
          'sui:signTransaction',
          'sui:signAndExecuteTransaction',
        ],
      }),
    ])
    expect(onChange).toHaveBeenCalledWith({ accounts })
  })

  it('refuses a connect reply without a session', async () => {
    mockRequest.mockResolvedValue({ type: 'connect' })
    const wallet = makeWallet()

    await expect(connect(wallet)).rejects.toMatchObject({
      code: DappErrorCode.INTERNAL_ERROR,
    })
    expect(wallet.accounts).toEqual([])
    expect(makeWallet().accounts).toEqual([])
  })

  it('restores the saved session on a silent connect, without a popup', async () => {
    mockRequest.mockResolvedValue({
      type: 'connect',
      session: await makeSession(),
    })
    await connect(makeWallet())
    mockRequest.mockClear()

    const { accounts } = await connect(makeWallet(), true)
    expect(accounts.map((account) => account.address)).toEqual([ADDRESS])
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it('disconnects when the session expires while the page is open', async () => {
    vi.useFakeTimers()
    try {
      mockRequest.mockResolvedValueOnce({
        type: 'connect',
        session: await makeSession('1h'),
      })
      const wallet = makeWallet()
      const [account] = (await connect(wallet)).accounts
      const onChange = vi.fn()
      wallet.features['standard:events'].on('change', onChange)

      vi.advanceTimersByTime(2 * 60 * 60 * 1000)

      expect((await connect(wallet, true)).accounts).toEqual([])
      expect(onChange).toHaveBeenCalledWith({ accounts: [] })
      await expect(
        wallet.features['sui:signPersonalMessage'].signPersonalMessage({
          message: new Uint8Array([1]),
          account: account as NonNullable<typeof account>,
        }),
      ).rejects.toMatchObject({ code: DappErrorCode.NOT_CONNECTED })
      expect(mockRequest).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('signs without localStorage, with the session kept in memory', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    })
    const session = await makeSession()
    mockRequest.mockResolvedValueOnce({ type: 'connect', session })
    const wallet = makeWallet()
    const [account] = (await connect(wallet)).accounts
    mockRequest.mockResolvedValueOnce({ bytes: 'Ynl0ZXM=', signature: 'sig' })

    await wallet.features['sui:signPersonalMessage'].signPersonalMessage({
      message: new Uint8Array([1]),
      account: account as NonNullable<typeof account>,
    })
    expect(mockRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ session }),
      }),
    )
  })

  it('forgets an expired session', async () => {
    const expired = Math.floor(Date.now() / 1000) - 60
    mockRequest.mockResolvedValue({
      type: 'connect',
      session: await makeSession(expired),
    })
    await connect(makeWallet())

    expect(makeWallet().accounts).toEqual([])
  })

  it('sends the saved session back with a signing request', async () => {
    const session = await makeSession()
    mockRequest.mockResolvedValueOnce({ type: 'connect', session })
    const wallet = makeWallet()
    const [account] = (await connect(wallet)).accounts
    mockRequest.mockResolvedValueOnce({ bytes: 'Ynl0ZXM=', signature: 'sig' })

    const result = await wallet.features[
      'sui:signPersonalMessage'
    ].signPersonalMessage({
      message: new TextEncoder().encode('hello'),
      account: account as NonNullable<typeof account>,
    })

    expect(mockRequest).toHaveBeenLastCalledWith({
      vaultOrigin: ORIGIN,
      appName: 'Assembly',
      payload: {
        type: 'sign-personal-message',
        chain: 'sui:testnet',
        message: toBase64(new TextEncoder().encode('hello')),
        address: ADDRESS,
        session,
      },
    })
    expect(result).toEqual({ bytes: 'Ynl0ZXM=', signature: 'sig' })
  })

  it('disconnects when the vault refuses the session as not connected', async () => {
    mockRequest.mockResolvedValueOnce({
      type: 'connect',
      session: await makeSession(),
    })
    const wallet = makeWallet()
    const [account] = (await connect(wallet)).accounts
    mockRequest.mockRejectedValueOnce(
      new DappError(DappErrorCode.NOT_CONNECTED, 'Connect first.'),
    )

    await expect(
      wallet.features['sui:signPersonalMessage'].signPersonalMessage({
        message: new Uint8Array([1]),
        account: account as NonNullable<typeof account>,
      }),
    ).rejects.toMatchObject({ code: DappErrorCode.NOT_CONNECTED })
    expect(wallet.accounts).toEqual([])
    expect(makeWallet().accounts).toEqual([])
  })

  it('stays connected when a signature is refused for another reason', async () => {
    mockRequest.mockResolvedValueOnce({
      type: 'connect',
      session: await makeSession(),
    })
    const wallet = makeWallet()
    const [account] = (await connect(wallet)).accounts
    mockRequest.mockRejectedValueOnce(
      new DappError(DappErrorCode.USER_REJECTED, 'No.'),
    )

    await expect(
      wallet.features['sui:signPersonalMessage'].signPersonalMessage({
        message: new Uint8Array([1]),
        account: account as NonNullable<typeof account>,
      }),
    ).rejects.toMatchObject({ code: DappErrorCode.USER_REJECTED })
    expect(wallet.accounts).toHaveLength(1)
  })

  it('refuses to sign before connecting', async () => {
    const wallet = makeWallet()
    await expect(
      wallet.features['sui:signPersonalMessage'].signPersonalMessage({
        message: new Uint8Array([1]),
        account: {
          address: ADDRESS,
          publicKey: new Uint8Array(32),
          chains: ['sui:testnet'],
          features: [],
        },
      }),
    ).rejects.toMatchObject({ code: DappErrorCode.NOT_CONNECTED })
    expect(mockRequest).not.toHaveBeenCalled()
  })

  describe('transactions', () => {
    const connected = async () => {
      const session = await makeSession()
      mockRequest.mockResolvedValueOnce({ type: 'connect', session })
      const wallet = makeWallet()
      const [account] = (await connect(wallet)).accounts
      return {
        wallet,
        session,
        input: {
          transaction: { toJSON: vi.fn(async () => '{"version":2}') },
          account: account as NonNullable<typeof account>,
          chain: 'sui:testnet' as const,
        },
      }
    }

    /** The payload of the last request, prepared as `requestVault` would. */
    const lastPayload = () => {
      const payload = mockRequest.mock.lastCall?.[0].payload
      return typeof payload === 'function' ? payload() : payload
    }

    it('signs a transaction', async () => {
      const { wallet, session, input } = await connected()
      mockRequest.mockResolvedValueOnce({
        type: 'sign-transaction',
        bytes: 'dHg=',
        signature: 'sig',
      })

      await expect(
        wallet.features['sui:signTransaction'].signTransaction(input),
      ).resolves.toEqual({ bytes: 'dHg=', signature: 'sig' })
      // Serialized only once the popup is open
      expect(input.transaction.toJSON).not.toHaveBeenCalled()
      expect(await lastPayload()).toEqual({
        type: 'sign-transaction',
        transaction: '{"version":2}',
        chain: 'sui:testnet',
        address: ADDRESS,
        session,
      })
    })

    it('signs and executes a transaction', async () => {
      const { wallet, session, input } = await connected()
      const reply = {
        bytes: 'dHg=',
        signature: 'sig',
        digest: 'digest',
        effects: 'ZWZm',
      }
      mockRequest.mockResolvedValueOnce({
        type: 'sign-and-execute-transaction',
        ...reply,
      })

      await expect(
        wallet.features[
          'sui:signAndExecuteTransaction'
        ].signAndExecuteTransaction(input),
      ).resolves.toEqual(reply)
      expect(await lastPayload()).toEqual({
        type: 'sign-and-execute-transaction',
        transaction: '{"version":2}',
        chain: 'sui:testnet',
        address: ADDRESS,
        session,
      })
    })

    it('asks for the popup before anything async, to keep the click', async () => {
      const { wallet, input } = await connected()
      mockRequest.mockClear()
      mockRequest.mockReturnValue(new Promise(() => {}))

      void wallet.features[
        'sui:signAndExecuteTransaction'
      ].signAndExecuteTransaction(input)
      expect(mockRequest).toHaveBeenCalledTimes(1)
    })

    it('disconnects when the vault refuses the session as not connected', async () => {
      const { wallet, input } = await connected()
      mockRequest.mockRejectedValueOnce(
        new DappError(DappErrorCode.NOT_CONNECTED, 'Connect first.'),
      )

      await expect(
        wallet.features['sui:signTransaction'].signTransaction(input),
      ).rejects.toMatchObject({ code: DappErrorCode.NOT_CONNECTED })
      expect(wallet.accounts).toEqual([])
    })

    it('refuses to sign before connecting', async () => {
      const { input } = await connected()
      mockRequest.mockClear()
      const wallet = makeWallet()
      await wallet.features['standard:disconnect'].disconnect()

      await expect(
        wallet.features['sui:signTransaction'].signTransaction(input),
      ).rejects.toMatchObject({ code: DappErrorCode.NOT_CONNECTED })
      expect(mockRequest).not.toHaveBeenCalled()
    })
  })

  it('forgets the session on disconnect', async () => {
    mockRequest.mockResolvedValue({
      type: 'connect',
      session: await makeSession(),
    })
    const wallet = makeWallet()
    await connect(wallet)

    await wallet.features['standard:disconnect'].disconnect()
    expect(wallet.accounts).toEqual([])
    expect(makeWallet().accounts).toEqual([])
  })
})

describe('registerEveVaultWebWallet', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  const stubPage = (search: string) => {
    // Only the request matters here, not its reply
    mockRequest.mockReturnValue(new Promise(() => {}))
    vi.stubGlobal(
      'window',
      Object.assign(new EventTarget(), { location: { search } }),
    )
    vi.stubGlobal('document', { title: 'Assembly' })
  }

  it("uses the vault of the page's tenant and the page title", () => {
    vi.stubEnv('VITE_EVE_WORLD_TIER', '')
    vi.stubEnv('VITE_EVE_VAULT_WEB_ORIGIN', '')
    stubPage('?tenant=tetra')
    const { wallet, unregister } = registerEveVaultWebWallet()

    void wallet.features['standard:connect'].connect()
    expect(mockRequest).toHaveBeenCalledWith({
      vaultOrigin: 'https://test.evevault.evefrontier.com',
      appName: 'Assembly',
      payload: { type: 'connect' },
    })
    unregister()
  })

  it('takes an origin and name from the dApp', () => {
    stubPage('')
    const { wallet, unregister } = registerEveVaultWebWallet({
      origin: 'https://evevault.evefrontier.com/',
      appName: 'My dApp',
    })

    void wallet.features['standard:connect'].connect()
    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        vaultOrigin: 'https://evevault.evefrontier.com',
        appName: 'My dApp',
      }),
    )
    unregister()
  })
})
