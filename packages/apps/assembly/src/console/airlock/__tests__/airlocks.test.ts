import { describe, expect, it } from 'vitest'

import { entity } from '../../__tests__/fixtures'
import { buildAirlocks } from '../airlocks'

describe('buildAirlocks', () => {
  it('lists each airlock with its section', () => {
    expect(buildAirlocks(entity())).toMatchObject([
      { code: '#000012', typeId: '98662', sectionName: 'Section 2' },
    ])
  })
})
