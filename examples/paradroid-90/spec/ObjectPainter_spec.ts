import { describe, it, expect } from 'vitest'
import { IndexedSurface, IndexedSheet } from '../../../index.ts'
import { ObjectPainter } from '../src/ObjectPainter.ts'
import type { PictureSheets } from '../src/PictureSheets.ts'
import type { Picture } from '../common/types.ts'

const SPRITE = 0x04
const SHADOW = 0x28
const DOUBLE = 0x18
const POINT = 0x14
const POINT_SHADOWED = 0x34
const KEPT = 0x3c
const SHADOWED = 0x40
const BOX = 0x30

// Frame 0: two by two, its bottom right empty; frame 1: one pixel, drawn a pixel right of the object's point
const frame = (width: number, height: number, pixels: number[]) => new IndexedSurface({ width, height, transparent: true, pixels: Int16Array.from(pixels) })
const PICTURES = {
  frames: new IndexedSheet([frame(2, 2, [1, 2, 3, -1]), frame(1, 1, [5])]),
  frameOffsets: [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }]
} as unknown as PictureSheets

function screen () {
  const s = new IndexedSurface({ width: 32, height: 8 })
  s.clear(7)
  return s
}

// An object as the server sends it, clipped to the whole screen unless given a clip
function object (draw: number, frame: number, x: number, y: number, { depth = 8, top = 0, bottom = 8, left = 0, right = 32, offset = 0, step = 0 } = {}): Picture {
  return [draw, frame, x, y, depth, 0, top, bottom, left, right, offset, 0, step]
}

// The pixels that are not the screen's 7, as 'x,y:c'
function drawn (s: IndexedSurface): string[] {
  const out: string[] = []
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) if (s.get(x, y) !== 7) out.push(x + ',' + y + ':' + s.get(x, y))
  return out
}

describe('ObjectPainter', () => {
  it('should draw a sprite at its point, its empty pixels leaving the screen', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(SPRITE, 0, 2, 1)])
    expect(drawn(s)).toEqual(['2,1:1', '3,1:2', '2,2:3'])
  })

  it('should draw a kept object as a sprite', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(KEPT, 0, 2, 1)])
    expect(drawn(s)).toEqual(['2,1:1', '3,1:2', '2,2:3'])
  })

  it('should offset a sprite by its frame\'s offset', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(SPRITE, 1, 2, 1)])
    expect(drawn(s)).toEqual(['3,1:5'])
  })

  it('should clip a sprite to its clip box', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(SPRITE, 0, 2, 1, { left: 3, top: 0, bottom: 2 })])
    expect(drawn(s)).toEqual(['3,1:2'])
  })

  it('should draw nothing for a frame it does not have', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(SPRITE, 9, 2, 1), object(SHADOW, 9, 2, 1)])
    expect(drawn(s)).toEqual([])
  })

  it('should darken what lies under a shadow by a shade (bit 0 cleared)', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(SHADOW, 0, 2, 1)])
    expect(drawn(s)).toEqual(['2,1:6', '3,1:6', '2,2:6'])
  })

  it('should give the darker shade as bit 0 cleared', () => {
    expect(ObjectPainter.darker(7)).toEqual(6)
    expect(ObjectPainter.darker(6)).toEqual(6)
    expect(ObjectPainter.darker(17)).toEqual(16)
  })

  it('should draw a shadowed sprite with its shadow moved a pixel each way for four of depth', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(SHADOWED, 0, 2, 1, { depth: 12 })])
    expect(drawn(s)).toEqual(['2,1:1', '3,1:2', '2,2:3', '3,2:6', '4,2:6', '3,3:6'])
  })

  it('should draw no shadow for a shadowed sprite at the shadow\'s own depth', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(SHADOWED, 0, 2, 1, { depth: 8 })])
    expect(drawn(s)).toEqual(['2,1:1', '3,1:2', '2,2:3'])
  })

  it('should draw a wide object as its frame and the next, the next at the offset', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(DOUBLE, 0, 2, 1, { offset: 4 })])
    expect(drawn(s)).toEqual(['2,1:1', '3,1:2', '7,1:5', '2,2:3'])
  })

  it('should draw a wide object the other way round for a negative offset', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(DOUBLE, 0, 2, 1, { offset: -4 })])
    expect(drawn(s)).toEqual(['3,1:5', '6,1:1', '7,1:2', '6,2:3'])
  })

  it('should draw a point in colours 0-15 as they are', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(POINT, 0, 4, 2, { step: 0x2c })])
    expect(drawn(s)).toEqual(['4,2:12'])
  })

  it('should clear a plane for a point in colours 16-19', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(POINT, 0, 4, 2, { step: 0x11 }), object(POINT, 0, 5, 2, { step: 0x12 })])
    expect(drawn(s)).toEqual(['4,2:5', '5,2:3'])
  })

  it('should draw nothing for a point in a colour from 20', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(POINT, 0, 4, 2, { step: 0x14 })])
    expect(drawn(s)).toEqual([])
  })

  it('should not draw a point outside its clip box', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(POINT, 0, 4, 2, { step: 1, left: 5 }), object(POINT, 0, 4, 2, { step: 1, bottom: 2 })])
    expect(drawn(s)).toEqual([])
  })

  it('should draw a shadowed point with a shade darker below and right of it', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(POINT_SHADOWED, 0, 4, 2, { step: 3, depth: 16 })])
    expect(drawn(s)).toEqual(['4,2:3', '6,4:6'])
  })

  it('should fill a box over whole bytes, in words, in its pattern\'s colour', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(BOX, 0, 0, 0, { top: 2, bottom: 4, left: 3, right: 26, step: 0x12 })])
    const out = drawn(s)
    expect(out.length).toEqual(32)
    expect(out[0]).toEqual('0,2:2')
    expect(out[15]).toEqual('15,2:2')
    expect(out[16]).toEqual('0,3:2')
  })

  it('should keep a box within the screen', () => {
    const s = screen()
    expect(() => new ObjectPainter({ pictures: PICTURES }).paint(s, [object(BOX, 0, 0, 0, { top: -4, bottom: 20, left: 0, right: 64, step: 1 })])).not.toThrow()
    expect(drawn(s).length).toEqual(32 * 8)
  })

  it('should draw nothing for a kind it does not know', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(0x08, 0, 2, 1)])
    expect(drawn(s)).toEqual([])
  })

  it('should draw the objects in the order sent', () => {
    const s = screen()
    new ObjectPainter({ pictures: PICTURES }).paint(s, [object(POINT, 0, 2, 1, { step: 9 }), object(SPRITE, 0, 2, 1)])
    expect(s.get(2, 1)).toEqual(1)
  })
})
