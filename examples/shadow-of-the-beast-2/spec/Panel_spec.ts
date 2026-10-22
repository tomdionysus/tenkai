import { describe, it, expect } from 'vitest'
import { IndexedFont } from '../../../index.ts'
import { Panel } from '../src/Panel.ts'
import { TextStrip } from '../src/TextStrip.ts'

describe('Panel', () => {
  it('should empty the flask a row for every 2 points of energy lost', () => {
    expect([80, 79, 78, 77, 74, 1, 0, -5].map(Panel.emptied)).toEqual([0, 0, 1, 1, 3, 39, 40, 40])
  })
})

describe('TextStrip', () => {
  const COLOURS = [0xa7a, 0x969, 0x858, 0x747, 0x636, 0x525, 0x414, 0x303, 0x202, 0x101, 0, 0, 0, 0]
  const strip = (): TextStrip => new TextStrip({
    font: new IndexedFont({ characters: {}, widths: [], layers: { 1: [] } }),
    colours: COLOURS,
    rows: [193, 201],
    left: -8
  })

  it('should be black until a message is shown, then fade in a place a step, hold, and fade out', () => {
    const t = strip()
    expect(t.lineColours(7)).toEqual(new Array(7).fill(0))
    t.show(['HELLO'])
    const firsts = []
    for (let i = 0; i < 12; i++) {
      t.update()
      firsts.push(t.lineColours(7)[0])
    }
    expect(firsts).toEqual([0, 0x101, 0x202, 0x303, 0x414, 0x525, 0x636, 0x747, 0x858, 0x969, 0xa7a, 0xa7a])
    expect(t.lineColours(7)).toEqual(COLOURS.slice(0, 7))
    for (let i = 0; i < TextStrip.HOLD; i++) t.update()
    expect(t.state).toBe('fading out')
    for (let i = 0; i < 12; i++) t.update()
    expect([t.state, t.lineColours(7)[0]]).toEqual(['hidden', 0])
  })
})
