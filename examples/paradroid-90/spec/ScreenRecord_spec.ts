import { describe, it, expect, beforeEach } from 'vitest'
import { ScreenRecord } from '../common/ScreenRecord.ts'
import type { LetterEntry, Picture } from '../common/types.ts'

describe('ScreenRecord', () => {
  let record: ScreenRecord

  beforeEach(() => {
    record = new ScreenRecord()
  })

  // A letter: [code, x, y, font, ink, waves]; a picture: [draw, frame, x, y, ...]
  const letter = (code: number, x: number, y: number): LetterEntry => [code, x, y, '1a', 0, -1]
  const picture = (draw: number, frame: number, x: number, y: number): Picture => [draw, frame, x, y, 0, 0, 0, 200, 0, 320, 0, 0, 0]

  it('should start with nothing on the screen', () => {
    expect(record.list()).toEqual([])
  })

  describe('letter', () => {
    it('should keep letters in the order drawn', () => {
      const a = letter(65, 0, 0)
      const b = letter(66, 8, 0)
      record.letter(a, 8)
      record.letter(b, 8)
      expect(record.list()).toEqual([['l', a], ['l', b]])
    })

    it('should replace a letter drawn where another was, moving it to the top', () => {
      const a = letter(65, 0, 0)
      const b = letter(66, 8, 0)
      const c = letter(67, 0, 0)
      record.letter(a, 8)
      record.letter(b, 8)
      record.letter(c, 8)
      expect(record.list()).toEqual([['l', b], ['l', c]])
    })
  })

  describe('picture', () => {
    it('should move a picture drawn again to the top', () => {
      const a = picture(0, 5, 10, 10)
      const b = picture(0, 6, 20, 20)
      record.picture(a)
      record.picture(b)
      record.picture(a)
      expect(record.list()).toEqual([['b', b], ['b', a]])
    })

    it('should keep different frames drawn at one place', () => {
      const a = picture(0, 5, 10, 10)
      const b = picture(0, 6, 10, 10)
      record.picture(a)
      record.picture(b)
      expect(record.list().length).toBe(2)
    })

    it('should let a frame-table picture cover another drawn at its place', () => {
      const a = picture(4, 5, 10, 10)
      const b = picture(4, 6, 10, 10)
      const c = picture(4, 7, 11, 10)
      record.picture(a)
      record.picture(c)
      record.picture(b)
      expect(record.list()).toEqual([['b', c], ['b', b]])
    })
  })

  describe('pixels', () => {
    it('should keep a block of pixels, one a place', () => {
      const a = { x: 8, y: 8, width: 2, height: 1, hex: '12' }
      const b = { x: 8, y: 8, width: 2, height: 1, hex: '34' }
      record.pixels(a)
      record.pixels(b)
      expect(record.list()).toEqual([['p', b]])
    })
  })

  describe('covered and restore', () => {
    it('should rub out the letters under the rectangles covered, and nothing else', () => {
      const under = letter(65, 100, 50)
      const clear = letter(66, 200, 50)
      const p = picture(4, 1, 100, 50)
      record.letter(under, 8)
      record.letter(clear, 8)
      record.picture(p)
      record.covered([110, 52, 10, 4])
      record.restore()
      expect(record.list()).toEqual([['l', clear], ['b', p]])
    })

    it('should take a letter as 16 high when its height is not known', () => {
      const a = letter(65, 0, 0)
      record.letter(a)
      record.covered([0, 15, 4, 4])
      record.restore()
      expect(record.list()).toEqual([])
    })

    it('should use a letter\'s height for what it covers', () => {
      const a = letter(65, 0, 0)
      record.letter(a, 8)
      record.covered([0, 8, 4, 4])
      record.restore()
      expect(record.list()).toEqual([['l', a]])
    })

    it('should restore each rectangle once', () => {
      record.covered([0, 0, 320, 200])
      record.restore()
      const a = letter(65, 0, 0)
      record.letter(a, 8)
      record.restore()
      expect(record.list()).toEqual([['l', a]])
    })
  })

  describe('reset', () => {
    it('should clear the screen and the rectangles to restore', () => {
      record.letter(letter(65, 0, 0), 8)
      record.covered([0, 0, 320, 200])
      record.reset()
      expect(record.list()).toEqual([])
      expect(record.restoring).toEqual([])
    })
  })
})
