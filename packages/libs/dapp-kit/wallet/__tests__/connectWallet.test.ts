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

  it('picks the EVE Vault extension over the web wallet, whatever the order', () => {
    const extension = wallet('Eve Vault')
    expect(pickConnectWallet([wallet('Eve Vault Web'), extension])).toBe(
      extension,
    )
  })

  it('picks the client wallet over the web wallet', () => {
    const client = wallet('EVE Frontier Client Wallet')
    expect(pickConnectWallet([wallet('Eve Vault Web'), client])).toBe(client)
  })

  it('picks the web wallet when nothing is installed', () => {
    const web = wallet('Eve Vault Web')
    expect(pickConnectWallet([wallet('Slush'), web])).toBe(web)
  })

  it('never picks an unsupported wallet', () => {
    expect(pickConnectWallet([wallet('Slush')])).toBeUndefined()
  })

  it('returns nothing when no wallet is installed', () => {
    expect(pickConnectWallet([])).toBeUndefined()
  })
})
