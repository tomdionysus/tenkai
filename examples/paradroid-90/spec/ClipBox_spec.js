import { describe, it, expect } from 'vitest'
import { ClipBox } from '../common/ClipBox.js'
import { Memory } from '../tools/original/Memory.js'
import { ClipBoxReader } from '../tools/original/ClipBoxReader.js'

describe('ClipBox', () => {
  const memory = () => {
    const m = new Memory()
    m.setWord(0x100, 0x20)
    m.setWord(0x102, 0x1f)
    m.setWord(0x104, 0xc8)
    m.setWord(0x106, 0xfff0)
    m.setWord(0x108, 0x1111)
    m.setWord(0x10a, 0x2222)
    m.setWord(0x10c, 0x140)
    return m
  }

  it('should read its top, bar top and bottom lines', () => {
    const b = ClipBoxReader.read(memory(), 0x100)
    expect(b.top).toBe(0x20)
    expect(b.barTop).toBe(0x1f)
    expect(b.bottom).toBe(0xc8)
  })

  it('should read its left and right columns, skipping the words between', () => {
    const b = ClipBoxReader.read(memory(), 0x100)
    expect(b.left).toBe(-16)
    expect(b.right).toBe(0x140)
  })

  it('should be built from its lines and columns', () => {
    const b = new ClipBox({ top: 1, barTop: 0, bottom: 2, left: -3, right: 4 })
    expect([b.top, b.barTop, b.bottom, b.left, b.right]).toEqual([1, 0, 2, -3, 4])
  })
})
