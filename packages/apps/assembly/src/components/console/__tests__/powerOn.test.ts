import { describe, expect, it } from 'vitest'

import { powerOnNote, previewPowerOn } from '../powerOn'

/** MW at 10^4, as the console shows them */
const E4 = 10_000n

describe('powerOnNote', () => {
  it('blocks Power on when the Firm load would trip the grid', () => {
    const note = powerOnNote({ needMw: 20n * E4, outputMw: 0n })
    expect(note?.blocks).toBe(true)
    expect(note?.text).toBe('More power output needed to power on assembly')
  })

  it('warns without blocking when no generator makes power and nothing trips it', () => {
    const note = powerOnNote({ needMw: 0n, outputMw: 0n })
    expect(note?.blocks).toBe(false)
    expect(note?.text).toBe('No generator output, modules will stay unpowered')
  })

  it('says nothing when the load fits power the generators make', () => {
    expect(powerOnNote({ needMw: 20n * E4, outputMw: 50n * E4 })).toBeNull()
  })
})

describe('previewPowerOn', () => {
  it('gives each case its note when the panel is enabled', () => {
    const note = (variant: string) => {
      const check = previewPowerOn(variant, true)
      return check && powerOnNote(check)
    }
    expect(note('trip')?.blocks).toBe(true)
    expect(note('no-generator')?.blocks).toBe(false)
    expect(previewPowerOn('fits', true)).not.toBeNull()
    expect(note('fits')).toBeNull()
  })

  it('shows the real grid for actual, unknown variants or a build without the panel', () => {
    expect(previewPowerOn('actual', true)).toBeNull()
    expect(previewPowerOn('nonsense', true)).toBeNull()
    expect(previewPowerOn('trip', false)).toBeNull()
  })
})
