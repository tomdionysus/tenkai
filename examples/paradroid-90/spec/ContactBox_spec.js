import { describe, it, expect } from 'vitest'
import { ContactBox } from '../common/ContactBox.js'
import { Memory } from '../tools/original/Memory.js'
import { ContactBoxReader } from '../tools/original/ContactBoxReader.js'

describe('ContactBox', () => {
  it('should read where it starts and how many masks it covers, across then down', () => {
    const m = new Memory()
    m.setWord(0x100, 0xfff8)
    m.setWord(0x102, 2)
    m.setWord(0x104, 0x0010)
    m.setWord(0x106, 3)
    const b = ContactBoxReader.read(m, 0x100)
    expect(b.across).toBe(0xfff8)
    expect(b.acrossCount).toBe(2)
    expect(b.down).toBe(0x10)
    expect(b.downCount).toBe(3)
  })

  it('should be built from where it starts and how many masks it covers', () => {
    const b = new ContactBox({ across: 1, acrossCount: 2, down: 3, downCount: 4 })
    expect([b.across, b.acrossCount, b.down, b.downCount]).toEqual([1, 2, 3, 4])
  })
})
