import { describe, expect, it } from 'vitest'
import {
  type AutoConnectState,
  autoConnectTarget,
  type WalletConnectionStatus,
} from '../autoConnect'

const inGame: AutoConnectState = {
  autoConnect: true,
  status: 'disconnected',
  hasClientWallet: true,
  hasEveWallet: true,
  previouslyConnected: false,
  userDisconnected: false,
  alreadyAttempted: false,
}

const eveVaultOnly: AutoConnectState = {
  ...inGame,
  hasClientWallet: false,
}

describe('autoConnectTarget', () => {
  it('connects the client wallet on a first visit when autoConnect is on', () => {
    expect(autoConnectTarget(inGame)).toBe('inGame')
  })

  it('does not connect EVE Vault on a first visit, even with autoConnect', () => {
    expect(autoConnectTarget(eveVaultOnly)).toBeNull()
  })

  it('reconnects EVE Vault when this browser connected before', () => {
    expect(
      autoConnectTarget({ ...eveVaultOnly, previouslyConnected: true }),
    ).toBe('reconnect')
    expect(
      autoConnectTarget({
        ...eveVaultOnly,
        autoConnect: false,
        previouslyConnected: true,
      }),
    ).toBe('reconnect')
  })

  it('does not connect the client wallet after the user disconnected', () => {
    expect(autoConnectTarget({ ...inGame, userDisconnected: true })).toBeNull()
  })

  it('without autoConnect, only reconnects a previous session', () => {
    expect(autoConnectTarget({ ...inGame, autoConnect: false })).toBeNull()
    expect(
      autoConnectTarget({
        ...inGame,
        autoConnect: false,
        previouslyConnected: true,
      }),
    ).toBe('reconnect')
  })

  it.each<WalletConnectionStatus>(['connecting', 'reconnecting', 'connected'])(
    'waits while the Mysten status is %s',
    (status) => {
      expect(autoConnectTarget({ ...inGame, status })).toBeNull()
      expect(
        autoConnectTarget({
          ...eveVaultOnly,
          previouslyConnected: true,
          status,
        }),
      ).toBeNull()
    },
  )

  it('never connects without an EVE wallet', () => {
    expect(
      autoConnectTarget({
        ...inGame,
        hasClientWallet: false,
        hasEveWallet: false,
        previouslyConnected: true,
      }),
    ).toBeNull()
  })

  it('tries only once per page load', () => {
    expect(autoConnectTarget({ ...inGame, alreadyAttempted: true })).toBeNull()
  })
})
