import { describe, it, expect } from 'vitest'
import { Texts } from '../common/Texts.ts'
import type { TextsData } from '../common/types.ts'

describe('Texts', () => {
  const codes = (...c: number[]) => String.fromCharCode(...c)
  const exported = (): TextsData => ({
    blocks: [codes(0x41, 0x42, 0, 0x43, 0), codes(0x31, 0)],
    texts: { ab: [0, 0], c: [0, 3], one: [1, 0] },
    strings: { 7: 'c' },
    messageLines: ['ab'],
    descriptions: ['one'],
    ship: { texts: { 3: 'one' }, decks: [{ name: 'ab', note: 'c', title: 'one' }] },
    written: ['c']
  })

  it('should give a text\'s codes from its start', () => {
    const t = new Texts(exported())
    expect(t.code('ab', 1)).toBe(0x42)
    expect(t.code('c', 0)).toBe(0x43)
    expect(t.source('one').code(0)).toBe(0x31)
  })

  it('should show a write in every text over the same codes', () => {
    const t = new Texts(exported())
    t.setCode('c', 0, 0x44)
    expect(t.code('ab', 3)).toBe(0x44)
  })

  it('should refuse a write into a text the game does not write', () => {
    expect(() => new Texts(exported()).setCode('ab', 0, 1)).toThrow(/does not write: ab/)
  })

  it('should refuse a text it has not, or a code past its block', () => {
    const t = new Texts(exported())
    expect(() => t.code('none', 0)).toThrow(/no text named none/)
    expect(() => t.code('one', 2)).toThrow(/no code 2 in the text one/)
  })

  it('should name the texts the strings, messages, descriptions, ship and decks name', () => {
    const t = new Texts(exported())
    expect(t.string(7)).toBe('c')
    expect(() => t.string(8)).toThrow(/no string 8/)
    expect(t.messageLine(0)).toBe('ab')
    expect(t.description(0)).toBe('one')
    expect(t.shipText(3)).toBe('one')
    expect(t.deckText(0, 'note')).toBe('c')
  })
})
