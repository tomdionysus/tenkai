import { describe, it, expect } from 'vitest'
import { ScriptReader } from '../tools/original/ScriptReader.ts'
import { Memory } from '../tools/original/Memory.ts'

describe('ScriptReader', () => {
  it('should decode an instruction from the original\'s memory, once', () => {
    const data = new Memory()
    data.setWord(0x3000, (0x08 << 2) | 1)
    data.setWord(0x3002, 0xfff0)
    const book = new ScriptReader({ data, size: 0x9e })
    const i = book.at(0x3000)
    expect(i.name).toBe('setHeading')
    expect(i.a).toBe(-16)
    expect(i.next).toBe(0x3004)
    expect(book.at(0x3000)).toBe(i)
  })

  it('should read an init list, ended by the record\'s size', () => {
    const data = new Memory()
    data.setWord(0x2000, 0x10)
    data.setWord(0x2002, 5)
    data.setWord(0x2004, 0x9e)
    const l = new ScriptReader({ data, size: 0x9e }).list(0x2000)
    expect(l.sets).toEqual([[0x10, 5, false]])
    expect(l.end).toBe(0x2006)
  })

  it('should find the place after the first instruction the test accepts', () => {
    const data = new Memory()
    data.setWord(0x3000, (0x08 << 2) | 1)
    data.setWord(0x3004, 0x02 << 2)
    const book = new ScriptReader({ data, size: 0x9e })
    expect(book.after(0x3000, (i) => i.name === 'loopEnd')).toBe(0x3006)
  })
})
