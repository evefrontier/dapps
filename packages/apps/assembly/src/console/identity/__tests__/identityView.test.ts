import type {
  EntityData,
  EntityOwner,
  GridSummary,
} from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'

import { fuelSummary } from '../../__tests__/fixtures'
import { identityViewProps, shellLabel } from '../identityView'

const entity = (metadata: EntityData['metadata']): EntityData =>
  ({ key: { id: '1000000070926', tenant: 'test' }, metadata }) as EntityData

const owner = (name: string, wallet = `0x${'a'.repeat(64)}`): EntityOwner =>
  ({
    walletAddress: wallet,
    character: { metadata: { name } },
  }) as unknown as EntityOwner

const summary = {
  status: 'online',
  modulesOnline: 2,
  modulesTotal: 3,
  drawMw: '20000',
  outputMw: '150000',
} as unknown as GridSummary

describe('shellLabel', () => {
  it("uses the shell's character name, else its wallet", () => {
    expect(shellLabel(owner('Oro'))).toBe('Oro')
    expect(shellLabel(owner(''))).toMatch(/^0xaaa\.\.\./)
    expect(shellLabel(null)).toBe('Unknown')
  })
})

describe('identityViewProps', () => {
  const withGrid = (
    metadata: EntityData['metadata'],
    extra: Partial<EntityData> = {},
  ): EntityData =>
    ({
      key: { id: '1000000070926', tenant: 'test' },
      metadata,
      layout: { shellId: null, sections: [{}, {}, {}] },
      powerGrid: { lastSettledMs: '0' },
      ...extra,
    }) as unknown as EntityData

  it('builds the id, name, status, dapp link and the two row groups', () => {
    const props = identityViewProps({
      entity: withGrid({
        name: 'Outpost Forge',
        description: 'Refining',
        url: 'example.com',
      }),
      owner: owner('Oro'),
      summary: fuelSummary({ drawMw: 30000n, outputMw: 150000n }),
      controllerCount: 3,
      nowMs: 14 * 60_000,
    })
    expect(props.assemblyId).toBe('1000000070926')
    expect(props.name).toBe('Outpost Forge')
    expect(props.description).toBe('Refining')
    expect(props.lamp).toEqual({ state: 'on', label: 'Online' })
    expect(props.dapp).toEqual({
      label: 'example.com',
      href: 'https://example.com/',
    })
    expect(props.groups).toEqual([
      [
        { label: 'Shell', value: 'Oro' },
        { label: 'Controllers', value: '3' },
      ],
      [
        { label: 'Fuel', value: '50%' },
        { label: 'Power grid', value: '3 / 15 MW' },
        { label: 'Sections', value: '3' },
        { label: 'Settled', value: '14 min ago' },
      ],
    ])
  })

  it('hides the controller count from visitors and handles no metadata or grid', () => {
    const props = identityViewProps({
      entity: entity(null),
      owner: null,
      summary: null,
      controllerCount: null,
      nowMs: 0,
    })
    expect(props.name).toBeNull()
    expect(props.description).toBeUndefined()
    expect(props.dapp).toBeUndefined()
    expect(props.lamp).toEqual({ state: 'off', label: 'No grid' })
    expect(props.groups).toEqual([[{ label: 'Shell', value: 'Unknown' }]])
  })
})
