import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  abbreviateAddress,
  clickToCopy,
  formatDuration,
  formatM3,
  getStackVolume,
  getTxUrl,
  getVolumeM3,
  parseURL,
  removeTrailingZeros,
} from '../format'

describe('abbreviateAddress', () => {
  it('returns empty string for undefined or empty input', () => {
    expect(abbreviateAddress()).toBe('')
    expect(abbreviateAddress('')).toBe('')
  })

  it('abbreviates long address with default precision (5)', () => {
    expect(abbreviateAddress('0x1234567890abcdef1234567890abcdef')).toBe(
      '0x123...bcdef',
    )
  })

  it('abbreviates with custom precision', () => {
    expect(abbreviateAddress('0x1234567890abcdef', 3)).toBe('0x1...def')
  })

  it('returns full string when expanded is true', () => {
    const addr = '0x1234567890abcdef'
    expect(abbreviateAddress(addr, 5, true)).toBe(addr)
  })

  it('returns string as-is when length <= precision * 2', () => {
    expect(abbreviateAddress('0x12345', 5)).toBe('0x12345')
  })
})

describe('getTxUrl', () => {
  it('builds Suiscan URL for testnet', () => {
    expect(getTxUrl('sui:testnet', 'ABC123')).toBe(
      'https://suiscan.xyz/testnet/tx/ABC123',
    )
  })

  it('builds Suiscan URL for mainnet', () => {
    expect(getTxUrl('sui:mainnet', 'xyz789')).toBe(
      'https://suiscan.xyz/mainnet/tx/xyz789',
    )
  })
})

describe('parseURL', () => {
  it('strips https:// and returns the rest', () => {
    expect(parseURL('https://example.com/path')).toBe('example.com/path')
  })

  it('strips http:// and returns the rest', () => {
    expect(parseURL('http://foo.bar')).toBe('foo.bar')
  })

  it('returns string unchanged when no protocol', () => {
    expect(parseURL('example.com')).toBe('example.com')
  })
})

describe('clickToCopy', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('calls navigator.clipboard.writeText with the given string', async () => {
    await clickToCopy('hello')
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('hello')
  })
})

describe('removeTrailingZeros', () => {
  it('removes trailing zeros after last significant decimal', () => {
    expect(removeTrailingZeros('1.23000')).toBe('1.23')
    expect(removeTrailingZeros('1.100')).toBe('1.1')
  })

  it('removes trailing decimal zeros only', () => {
    expect(removeTrailingZeros('1.23400')).toBe('1.234')
  })

  it('handles integer-like string', () => {
    expect(removeTrailingZeros('1.0')).toBe('1')
  })
})

describe('getStackVolume', () => {
  it('multiplies item quantities by the volume per item', () => {
    expect(getStackVolume(80n, 1245073n, 0)).toBe(99605840n)
  })

  it('scales mass quantities by their decimals and rounds up, as the contract does', () => {
    // 592 kg at 311526 nano-m³ per kg (a real testnet stack)
    expect(getStackVolume(592000000000n, 311526n, 9)).toBe(184423392n)
    expect(getStackVolume(1n, 311526n, 9)).toBe(1n)
    expect(getStackVolume(0n, 311526n, 9)).toBe(0n)
  })
})

describe('getVolumeM3', () => {
  it('returns a stack volume in m³', () => {
    expect(getVolumeM3(2n, 10000000n)).toBe(0.02)
    expect(getVolumeM3(592000000000n, 311526n, 9)).toBe(0.184423392)
  })
})

describe('formatM3', () => {
  it('converts nano-m³ to m³', () => {
    expect(formatM3('260100000000')).toBe(260.1)
    expect(formatM3(BigInt('1000000000'))).toBe(1)
    expect(formatM3('352834018')).toBe(0.352834018)
  })
})

describe('formatDuration', () => {
  it('returns 0m 0s for zero', () => {
    expect(formatDuration(0)).toBe('0m 0s')
  })

  it('formats seconds only', () => {
    expect(formatDuration(45)).toBe('45s')
  })

  it('formats minutes and seconds', () => {
    expect(formatDuration(90)).toBe('01m 30s')
  })

  it('formats hours, minutes, seconds', () => {
    expect(formatDuration(3665)).toBe('01h 01m 05s')
  })

  it('formats days, hours, minutes, seconds', () => {
    expect(formatDuration(90061)).toBe('01d 01h 01m 01s')
  })
})
