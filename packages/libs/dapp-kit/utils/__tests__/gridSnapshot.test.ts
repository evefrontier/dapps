import { parseProjectedSnapshot as sdkParse } from '@evefrontier/world-sdk'
import { fromHex } from '@mysten/sui/utils'
import { describe, expect, it } from 'vitest'
import { parseProjectedSnapshot } from '../gridSnapshot'
import fixture from './fixtures/projectedSnapshot.testnet.json'

describe('parseProjectedSnapshot', () => {
  it('decodes a testnet snapshot exactly as the world SDK does', () => {
    const bytes = fromHex(fixture.bcs)
    const snapshot = parseProjectedSnapshot(bytes)

    expect(snapshot).toEqual(sdkParse(bytes))
    expect(snapshot.pools.some((pool) => pool.burnRate > 0n)).toBe(true)
  })
})
