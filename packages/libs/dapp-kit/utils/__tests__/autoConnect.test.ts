import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type AutoConnectSession,
  type AutoConnectState,
  runAutoConnect,
  shouldAutoConnect,
  type WalletConnectionStatus,
} from '../autoConnect'

const inGame: AutoConnectState = {
  autoConnect: true,
  status: 'disconnected',
  hasClientWallet: true,
  userDisconnected: false,
  alreadyAttempted: false,
}

describe('shouldAutoConnect', () => {
  it('connects the client wallet on a first visit when autoConnect is on', () => {
    expect(shouldAutoConnect(inGame)).toBe(true)
  })

  it('does not connect without the client wallet (EVE Vault only)', () => {
    expect(shouldAutoConnect({ ...inGame, hasClientWallet: false })).toBe(false)
  })

  it('does not connect without autoConnect', () => {
    expect(shouldAutoConnect({ ...inGame, autoConnect: false })).toBe(false)
  })

  it('does not connect the client wallet after the user disconnected', () => {
    expect(shouldAutoConnect({ ...inGame, userDisconnected: true })).toBe(false)
  })

  it.each<WalletConnectionStatus>(['connecting', 'reconnecting', 'connected'])(
    'waits while the Mysten status is %s',
    (status) => {
      expect(shouldAutoConnect({ ...inGame, status })).toBe(false)
    },
  )

  it('tries only once per page load', () => {
    expect(shouldAutoConnect({ ...inGame, alreadyAttempted: true })).toBe(false)
  })
})

describe('runAutoConnect', () => {
  // Stands in for Mysten's `$connection` store
  let liveStatus: WalletConnectionStatus
  let session: AutoConnectSession
  let connect: ReturnType<typeof vi.fn<() => void>>

  const run = (status: WalletConnectionStatus = liveStatus) =>
    runAutoConnect({
      state: { ...inGame, status },
      session,
      getLiveStatus: () => liveStatus,
      connect,
    })

  beforeEach(() => {
    vi.useFakeTimers()
    liveStatus = 'disconnected'
    session = { attempted: false }
    connect = vi.fn<() => void>()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('connects a tick later when Mysten has nothing to restore', () => {
    run()
    expect(connect).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(connect).toHaveBeenCalledOnce()
    expect(session.attempted).toBe(true)
  })

  it("lets Mysten's restore win when it starts after the render", () => {
    run('disconnected')
    // Mysten reads its saved session in a microtask, after React rendered
    liveStatus = 'reconnecting'
    vi.runAllTimers()
    expect(connect).not.toHaveBeenCalled()
    expect(session.attempted).toBe(false)
  })

  it('connects once the restore finds nothing', () => {
    run('reconnecting')
    vi.runAllTimers()
    expect(connect).not.toHaveBeenCalled()

    liveStatus = 'disconnected'
    run()
    vi.runAllTimers()
    expect(connect).toHaveBeenCalledOnce()
  })

  it('does not reconnect after a later drop to disconnected', () => {
    run('connected')
    expect(session.attempted).toBe(true)

    liveStatus = 'disconnected'
    run()
    vi.runAllTimers()
    expect(connect).not.toHaveBeenCalled()
  })

  it('tries only once even if the effect runs again', () => {
    run()
    vi.runAllTimers()
    run()
    vi.runAllTimers()
    expect(connect).toHaveBeenCalledOnce()
  })

  it('cancels the pending check on cleanup', () => {
    const cleanup = run()
    cleanup?.()
    vi.runAllTimers()
    expect(connect).not.toHaveBeenCalled()
    expect(session.attempted).toBe(false)
  })
})
