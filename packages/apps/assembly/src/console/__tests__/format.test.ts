import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ago,
  count,
  displayLocale,
  fuelAmount,
  hostOf,
  kg,
  m3,
  mw,
  shortCode,
  stackQuantity,
  timeLeft,
  units,
} from '../format'

describe('format', () => {
  it('turns fixed-point MW into up to two decimals', () => {
    expect(mw('150000')).toBe('15')
    expect(mw(2500n)).toBe('0.25')
    expect(mw('0')).toBe('0')
  })

  it('turns nano-m³ into m³ with up to two decimals', () => {
    expect(m3('260100000000')).toBe('260.1')
    expect(m3('352834018')).toBe('0.35')
    expect(m3(10_000_000n)).toBe('0.01')
    expect(m3('12345000000000')).toBe('12,345')
    expect(m3('0')).toBe('0')
  })

  it('keeps a volume too small for two decimals visible', () => {
    expect(m3('1245073')).toBe('0.0012')
    expect(m3('4999999')).toBe('0.005')
    expect(m3('1')).toBe('0.000000001')
  })

  it('shows item stacks as a count and mass stacks in kg', () => {
    expect(stackQuantity('12400', 0)).toBe('12,400')
    expect(stackQuantity('592000000000', 9)).toBe('592 kg')
    expect(stackQuantity('400000', 9)).toBe('0.0004 kg')
  })

  it('turns fixed-point fuel into whole units with separators', () => {
    expect(units('10000000')).toBe('1,000')
    expect(units(15_000n)).toBe('2')
  })

  it('formats counts with separators', () => {
    expect(count('12400')).toBe('12,400')
  })

  it('counts down in hours and minutes, then minutes and seconds, floored', () => {
    expect(timeLeft(2 * 3_600_000 + 3 * 60_000 + 59_999)).toBe('2 h 03 m')
    expect(timeLeft(3_600_000)).toBe('1 h 00 m')
    expect(timeLeft(3_599_999)).toBe('59 m 59 s')
    expect(timeLeft(12 * 60_000 + 5_500)).toBe('12 m 05 s')
    expect(timeLeft(0)).toBe('0 m 00 s')
    expect(timeLeft(-5_000)).toBe('0 m 00 s')
  })

  it('turns fixed-point kg into up to two decimals with separators', () => {
    expect(kg(998_198n)).toBe('99.82')
    expect(kg('10000000')).toBe('1,000.00')
    expect(fuelAmount(998_198n, 'kg')).toBe('99.82')
    expect(fuelAmount(998_198n, 'units')).toBe('100')
  })

  it('says how long ago, from minutes to days', () => {
    expect(ago(30_000)).toBe('just now')
    expect(ago(14 * 60_000)).toBe('14 min ago')
    expect(ago(3 * 3_600_000)).toBe('3 h ago')
    expect(ago(50 * 3_600_000)).toBe('2 d ago')
  })

  it('shows a component id as its last six digits', () => {
    expect(shortCode('1000000070928')).toBe('#070928')
  })

  it('shows a URL as host and path', () => {
    expect(hostOf('https://kestrel.example/halcyon')).toBe(
      'kestrel.example/halcyon',
    )
    expect(hostOf('https://kestrel.example/')).toBe('kestrel.example')
    expect(hostOf('not a url')).toBe('not a url')
  })
})

describe('displayLocale', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is en-US outside a browser', () => {
    expect(displayLocale()).toBe('en-US')
    expect(kg('10000000')).toBe('1,000.00')
  })

  it("formats in the viewer's locale in a browser", () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', { languages: ['de-DE'], language: 'de-DE' })
    expect(displayLocale()).toBe('de-DE')
    expect(kg('10000000')).toBe('1.000,00')
    expect(mw(2500n)).toBe('0,25')
    expect(units('12345678')).toBe('1.235')
    expect(m3('12345000000000')).toBe('12.345')
    expect(count(1234)).toBe('1.234')
  })
})
