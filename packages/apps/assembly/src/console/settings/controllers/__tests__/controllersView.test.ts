import type { CharacterSummary } from '@evefrontier/dapp-kit'
import { describe, expect, it } from 'vitest'

import { accessRows, candidates } from '../controllersView'

const id = (digit: string) => `0x${digit.repeat(64)}`

describe('accessRows', () => {
  const rows = [
    {
      key: 'c1',
      characterId: id('1'),
      name: 'Oro',
      address: id('a'),
      isShell: false,
    },
    {
      key: 'shell',
      characterId: id('2'),
      name: '',
      address: null,
      isShell: true,
    },
  ]

  it('gives the shell a Remove on every row but its own, with its label', () => {
    const removed: string[] = []
    const out = accessRows(rows, {
      viewerId: id('9'),
      role: 'shell',
      onRemove: (_, label) => removed.push(label),
    })
    out[0]?.onRemove?.()
    expect(removed).toEqual(['Oro'])
    expect(out[1]?.onRemove).toBeUndefined()
    expect(out[1]?.name).toBe('Unknown character')
  })

  it('gives a controller no Remove: the list is read-only', () => {
    const out = accessRows(rows, {
      viewerId: id('1'),
      role: 'controller',
      onRemove: () => {},
    })
    expect(out.map((row) => row.onRemove)).toEqual([undefined, undefined])
  })

  it('marks You on the viewer, or on the shell row for the shell', () => {
    const asController = accessRows(rows, {
      viewerId: id('1'),
      role: 'controller',
      onRemove: () => {},
    })
    expect(asController.map((row) => row.isYou)).toEqual([true, false])
    const asShell = accessRows(rows, {
      viewerId: null,
      role: 'shell',
      onRemove: () => {},
    })
    expect(asShell.map((row) => row.isYou)).toEqual([false, true])
  })
})

describe('candidates', () => {
  const character = (digit: string, name: string): CharacterSummary =>
    ({
      characterId: id(digit),
      keyId: `21120001${digit}`,
      name,
      walletAddress: id('f'),
    }) as CharacterSummary

  it("shows the character's in-game id, not the object id", () => {
    const out = candidates([character('1', 'Oro')], {
      controllers: [],
      shellId: null,
      onPick: () => {},
    })
    expect(out[0]?.code).toBe('#211200011')
  })

  it('falls back to the end of the object id when the event had no key', () => {
    const out = candidates([{ ...character('1', 'Oro'), keyId: '' }], {
      controllers: [],
      shellId: null,
      onPick: () => {},
    })
    expect(out[0]?.code).toBe(`#${id('1').slice(-6)}`)
  })

  it('tags the shell and existing controllers', () => {
    const out = candidates(
      [character('1', 'Oro'), character('2', ''), character('3', 'Vex')],
      { controllers: [id('2')], shellId: id('1'), onPick: () => {} },
    )
    expect(out.map((candidate) => candidate.tag)).toEqual([
      'Shell',
      'Controller',
      undefined,
    ])
    expect(out[1]?.name).toBe('Unnamed character')
  })
})
