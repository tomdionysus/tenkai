import { describe, it, expect } from 'vitest'
import { ShipColours } from '../common/ShipColours.ts'

const FIRST = ['000', '002', '0b0', '0f0', '531', '752', '973', 'b94', 'db5', 'ff6', '155', '377', '599', '8bb', 'bdd', 'fff']
const hex = (cs: number[]) => cs.map((c) => c.toString(16).padStart(3, '0'))

describe('ShipColours', () => {
  const colours = new ShipColours([FIRST])

  it('gives the deck its palette as it is', () => {
    expect(hex(colours.of(0, 'deck'))).toEqual(FIRST)
  })

  it('makes the flash palette as the original does (seen in its memory)', () => {
    expect(hex(colours.of(0, 'other')).slice(10)).toEqual(['366', '588', '699', '9bb', 'bcc', 'eee'])
    expect(hex(colours.of(0, 'other')).slice(0, 10)).toEqual(FIRST.slice(0, 10))
  })

  it('makes the cleared palette as the original does (seen in its memory)', () => {
    expect(hex(colours.of(0, 'cleared')).slice(10)).toEqual(['033', '255', '477', '799', 'acc', 'fff'])
  })

  it('shows colours at a level toward black or another colour', () => {
    const deck = colours.of(0, 'deck')
    expect(ShipColours.shown(deck, 255)).toEqual(FIRST)
    expect(ShipColours.shown(deck, 0)).toEqual(new Array(16).fill('000'))
    expect(ShipColours.shown(deck, 0, 0xfff)).toEqual(new Array(16).fill('fff'))
  })
})
