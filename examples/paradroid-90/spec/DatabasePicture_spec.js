import { describe, it, expect } from 'vitest'
import { DatabasePicture } from '../common/DatabasePicture.js'
import { Memory } from '../tools/original/Memory.js'
import { DatabasePictureReader } from '../tools/original/DatabasePictureReader.js'

describe('DatabasePicture', () => {
  const at = 0x8000
  const memory = () => {
    const m = new Memory()
    const words = [
      10, 20, 1,
      30, 40, 2,
      0xffff,
      100, 50, 3,
      0xfff0, 0xffe0, 0xfffe
    ]
    words.forEach((w, i) => m.setWord(at + i * 2, w))
    return m
  }

  it('should read the boxes up to a negative place', () => {
    const p = DatabasePictureReader.read(memory(), at)
    expect(p.boxes).toEqual([{ x: 10, y: 20, step: 1 }, { x: 30, y: 40, step: 2 }])
  })

  it('should read the two frames after the end, signed', () => {
    const p = DatabasePictureReader.read(memory(), at)
    expect(p.frames).toEqual([{ x: 100, y: 50, depth: 3 }, { x: -16, y: -32, depth: -2 }])
  })

  it('should read a picture with no boxes', () => {
    const m = new Memory()
    m.setWord(at, 0x8000)
    m.setWord(at + 2, 7)
    const p = DatabasePictureReader.read(m, at)
    expect(p.boxes).toEqual([])
    expect(p.frames[0].x).toBe(7)
  })

  it('should be built from its boxes and frames', () => {
    const boxes = [{ x: 1, y: 2, step: 3 }]
    const frames = [{ x: 4, y: 5, depth: 6 }, { x: 7, y: 8, depth: 9 }]
    const p = new DatabasePicture({ boxes, frames })
    expect(p.boxes).toBe(boxes)
    expect(p.frames).toBe(frames)
  })
})
