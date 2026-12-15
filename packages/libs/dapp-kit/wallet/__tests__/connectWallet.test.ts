import { describe, expect, it } from 'vitest'
import { pickConnectWallet } from '../connectWallet'

const wallet = (name: string) => ({ name })

describe('pickConnectWallet', () => {
  it('picks EVE Vault over a wallet listed before it', () => {
    const vault = wallet('Eve Vault')
    expect(pickConnectWallet([wallet('Some Sui Wallet'), vault])).toBe(vault)
  })

  it('picks the in-game client wallet', () => {
    const client = wallet('EVE Frontier Client Wallet')
    expect(pickConnectWallet([wallet('Some Sui Wallet'), client])).toBe(client)
  })

  it('never picks an unsupported wallet', () => {
    expect(pickConnectWallet([wallet('Slush')])).toBeUndefined()
  })

  it('returns nothing when no wallet is installed', () => {
    expect(pickConnectWallet([])).toBeUndefined()
  })
})
