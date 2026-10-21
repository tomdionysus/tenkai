import { describe, it, expect, beforeEach } from 'vitest'
import { TextCursor } from '../common/TextCursor.ts'
import { TextReader } from '../common/TextReader.ts'
import { Texts } from '../common/Texts.ts'
import type { Fonts } from '../common/Fonts.ts'
import type { Inks } from '../common/Inks.ts'
import type { PrintedLetter } from '../common/TextCursor.ts'
import type { TextsData } from '../common/types.ts'

describe('TextCursor', () => {
  const FONT = 'MAIN'
  const OTHER_FONT = 'OTHR'
  // A font 8 rows high, 10 pixels a letter when fixed; its letters 3 wide (W 6), drawn a pixel in; no letter for ~
  const font = {
    height: 8,
    width: 10,
    glyph: (c: number) => (c === 0x7e ? null : { x: 1, width: c === 0x57 ? 6 : 3 })
  }
  const fonts = {
    of: () => font,
    named: (name: string) => (name === OTHER_FONT ? { name: OTHER_FONT } : null)
  } as unknown as Fonts
  const inks = {
    named: (name: number) => (name === 0x0042 ? { row: (i: number) => new Array(16).fill(i + 1) } : null)
  } as unknown as Inks
  const codes = (...c: number[]) => String.fromCharCode(...c)
  let letters: PrintedLetter[]
  let cursor: TextCursor
  // The cursor's texts: the text given, and string 1 ('AA')
  const text = (...c: number[]) => {
    cursor.texts = new Texts({ blocks: [codes(...c), codes(0x41, 0x41, 0)], texts: { printed: [0, 0], aa: [1, 0] }, strings: { 1: 'aa' } } as unknown as TextsData)
    return 'printed'
  }
  beforeEach(() => {
    letters = []
    cursor = new TextCursor({ texts: null as unknown as Texts, reader: new TextReader(), fonts, inks, state: { font: FONT, proportional: 1 }, letter: (l: PrintedLetter) => letters.push(l) })
  })

  it('should start from the state given', () => {
    expect(cursor.font).toBe(FONT)
    expect(cursor.proportional).toBe(1)
    expect(cursor.x).toBe(0)
  })

  it('should know the most rows a font has', () => {
    expect(TextCursor.ROWS).toBe(26)
  })

  it('should wrap its words at 16 bits and give its place signed', () => {
    cursor.x = 0x1fffe
    cursor.y = -1
    expect(cursor.x).toBe(0xfffe)
    expect(cursor.signedX).toBe(-2)
    expect(cursor.signedY).toBe(-1)
  })

  it('should print letters, moving on by each one\'s width and the spacing', () => {
    cursor.spacing = 1
    cursor.y = 20
    const end = cursor.print(text(0x41, 0x57, 0x41, 0))
    expect(end).toBe(4)
    expect(letters.map((l) => [l.code, l.x, l.y])).toEqual([[0x41, 1, 20], [0x57, 5, 20], [0x41, 12, 20]])
    expect(cursor.x).toBe(15)
    expect(cursor.code).toBe(0x41)
  })

  it('should move on by the font\'s width when widths are fixed', () => {
    cursor.print(text(23, 0x41, 0x57, 0))
    expect(cursor.proportional).toBe(0)
    expect(cursor.x).toBe(20)
    cursor.print(text(24, 0x41, 0))
    expect(cursor.proportional).toBe(1)
    expect(cursor.x).toBe(23)
  })

  it('should report a letter\'s font and that it was printed, not drawn', () => {
    cursor.print(text(0x41, 0))
    expect(letters[0].font).toBe(FONT)
    expect(letters[0].drawn).toBe(false)
  })

  it('should report letters drawn by objects as drawn, and stop being quiet after', () => {
    cursor.quietly(() => cursor.print(text(0x41, 0)))
    expect(letters[0].drawn).toBe(true)
    expect(cursor.quiet).toBe(false)
    expect(() => cursor.quietly(() => { throw new Error('x') })).toThrow('x')
    expect(cursor.quiet).toBe(false)
  })

  it('should neither print nor move for a letter the font does not have', () => {
    cursor.print(text(0x7e, 0))
    expect(letters).toEqual([])
    expect(cursor.x).toBe(0)
  })

  it('should set the cursor across, down and both', () => {
    cursor.print(text(2, 0x01, 0x20, 0))
    expect(cursor.x).toBe(0x120)
    cursor.print(text(3, 0x40, 0))
    expect(cursor.y).toBe(0x40)
    cursor.print(text(4, 0x00, 0x10, 0x50, 0))
    expect([cursor.x, cursor.y]).toEqual([0x10, 0x50])
  })

  it('should not set the cursor below the screen', () => {
    cursor.y = 5
    cursor.print(text(3, 0xc8, 0))
    expect(cursor.y).toBe(5)
    cursor.print(text(4, 0x00, 0x10, 0xff, 0))
    expect([cursor.x, cursor.y]).toEqual([0x10, 5])
  })

  it('should move the cursor across by a word and down by a signed byte', () => {
    cursor.x = 0x10
    cursor.y = 0x10
    cursor.print(text(5, 0xff, 0xfe, 0))
    expect(cursor.x).toBe(0x0e)
    cursor.print(text(6, 0xfc, 0))
    expect(cursor.y).toBe(0x0c)
    cursor.print(text(7, 0x00, 0x02, 0x04, 0))
    expect([cursor.x, cursor.y]).toEqual([0x10, 0x10])
  })

  it('should print a string from the table', () => {
    const end = cursor.print(text(0x57, 8, 1, 0x57, 0))
    expect(letters.map((l) => l.code)).toEqual([0x57, 0x41, 0x41, 0x57])
    expect(end).toBe(5)
  })

  it('should start a new line at the margin, a font\'s height and the leading down', () => {
    cursor.margin = 4
    cursor.leading = 2
    cursor.x = 100
    cursor.y = 10
    cursor.print(text(9, 0))
    expect([cursor.x, cursor.y]).toEqual([4, 20])
  })

  it('should not start a new line below the screen', () => {
    cursor.y = 0xb8
    cursor.print(text(9, 0))
    expect(cursor.x).toBe(0)
    expect(cursor.y).toBe(0xb8)
  })

  it('should set the spacing and leading as signed bytes, and the margin', () => {
    cursor.print(text(14, 0xff, 15, 0x03, 17, 0x20, 0))
    expect(cursor.spacing).toBe(0xffff)
    expect(cursor.leading).toBe(3)
    expect(cursor.margin).toBe(0x20)
  })

  it('should repeat a letter', () => {
    cursor.code = 0x41
    cursor.print(text(18, 3, 0))
    expect(letters.length).toBe(3)
    expect(cursor.x).toBe(9)
  })

  it('should repeat a letter as many times as a word counts for a count of nought', () => {
    cursor.code = 0x41
    cursor.print(text(18, 0, 0))
    expect(letters.length).toBe(0x10000)
  })

  it('should save and restore the cursor', () => {
    cursor.x = 0x123
    cursor.y = 0x45
    cursor.print(text(21, 0))
    expect(cursor.saved).toBe(0x01230045)
    cursor.x = 0
    cursor.y = 0
    cursor.print(text(22, 0))
    expect([cursor.x, cursor.y]).toEqual([0x123, 0x45])
  })

  it('should skip the byte after the game\'s hook', () => {
    cursor.print(text(28, 0x41, 0x57, 0))
    expect(letters.map((l) => l.code)).toEqual([0x57])
  })

  it('should ignore control codes it does not know', () => {
    const end = cursor.print(text(1, 0x41, 0))
    expect(letters.length).toBe(1)
    expect(end).toBe(3)
  })

  it('should select a font by name, its rows flat and widths proportional', () => {
    cursor.proportional = 0
    cursor.waves[0] = 5
    cursor.print(text(16, 0x4f, 0x54, 0x48, 0x52, 0))
    expect(cursor.font).toBe(OTHER_FONT)
    expect(cursor.proportional).toBe(1)
    expect(cursor.waves[0]).toBe(0)
  })

  it('should keep its font for a name it does not know', () => {
    cursor.print(text(16, 0x4e, 0x4f, 0x4e, 0x45, 0))
    expect(cursor.font).toBe(FONT)
  })

  it('should colour the font\'s rows from an ink, and report it as hex', () => {
    cursor.print(text(20, 0x00, 0x42, 0x41, 0))
    expect(cursor.colours[0]).toBe(1)
    expect(cursor.colours[16 * 7 + 15]).toBe(8)
    expect(cursor.colours[16 * 8]).toBe(0)
    const ink = letters[0].ink
    expect(ink.length).toBe(8 * 16 * 2)
    expect(ink.slice(0, 4)).toBe('0101')
    expect(ink.slice(-2)).toBe('08')
  })

  it('should keep its colours for an ink it does not know', () => {
    cursor.print(text(20, 0x00, 0x43, 0))
    expect(cursor.colours.every((c: number) => c === 0)).toBe(true)
  })

  it('should report no waves while the rows are flat', () => {
    cursor.print(text(0x41, 0))
    expect(letters[0].waves).toBeNull()
  })

  it('should slant the rows across, half a step either side', () => {
    cursor.print(text(11, 0x41, 0))
    expect(Array.from(cursor.waveAcross.slice(0, 8))).toEqual([0x8c0, 0x640, 0x3c0, 0x140, 0xfec0, 0xfc40, 0xf9c0, 0xf740])
    expect(letters[0].waves).toEqual([0x8c0, 0x640, 0x3c0, 0x140, -0x140, -0x3c0, -0x640, -0x8c0])
  })

  it('should slant the rows down, each one less', () => {
    cursor.print(text(13, 0))
    expect(Array.from(cursor.waveDown.slice(0, 8))).toEqual([3, 2, 1, 0, 0xffff, 0xfffe, 0xfffd, 0xfffc])
  })

  it('should slant the rows up, each one more', () => {
    cursor.print(text(19, 0))
    expect(Array.from(cursor.waveDown.slice(0, 8))).toEqual([0xfffc, 0xfffd, 0xfffe, 0xffff, 0, 1, 2, 3])
  })

  it('should sum the waves down and across into the waves drawn', () => {
    cursor.print(text(13, 11, 0x41, 0))
    expect(letters[0].waves![0]).toBe(0x8c0 + 3)
    expect(letters[0].waves![7]).toBe(-0x8c0 - 4)
  })

  it('should set the rows flat again', () => {
    cursor.print(text(11, 13, 10, 12, 0x41, 0))
    expect(letters[0].waves).toBeNull()
  })

  it('should read its texts from the store it is given', () => {
    const texts = { source: (name: string) => ({ code: (i: number) => (name === 'given' && i === 0 ? 0x41 : 0) }) } as unknown as Texts
    const c = new TextCursor({ texts, reader: new TextReader(), fonts, inks, state: { font: FONT }, letter: (l: PrintedLetter) => letters.push(l) })
    expect(c.print('given')).toBe(2)
    expect(letters.length).toBe(1)
  })

  it('should give back the same values when made from its values', () => {
    cursor.print(text(2, 0, 0x30, 3, 0x40, 14, 2, 20, 0, 0x42, 13, 11, 21, 0x41, 0))
    const copy = new TextCursor({ texts: cursor.texts, reader: new TextReader(), fonts, inks, state: cursor.values() })
    expect(copy.values()).toEqual(cursor.values())
  })
})
