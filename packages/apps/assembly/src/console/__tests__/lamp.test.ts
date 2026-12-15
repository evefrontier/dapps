import type { GridSummary } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'

import { gridLamp } from '../lamp'

describe('gridLamp', () => {
  const summary = (status: GridSummary['status']) => ({ status }) as GridSummary

  it('maps the grid status to the big lamp', () => {
    expect(gridLamp(summary('online'))).toEqual({ lamp: 'on', label: 'Online' })
    expect(gridLamp(summary('off'))).toEqual({
      lamp: 'main',
      label: 'Power off',
    })
    expect(gridLamp(summary('noPower'))).toEqual({
      lamp: 'wait',
      label: 'No power',
    })
    expect(gridLamp(null)).toEqual({ lamp: 'off', label: 'No grid' })
  })
})
