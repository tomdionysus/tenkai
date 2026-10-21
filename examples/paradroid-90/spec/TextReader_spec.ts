import { describe, it, expect, beforeEach } from 'vitest'
import { TextReader } from '../common/TextReader.ts'

describe('TextReader', () => {
  let reader: TextReader

  // A text as the reader reads it: its codes from its start
  const text = (codes: number[]) => ({ code: (i: number) => codes[i] })

  beforeEach(() => {
    reader = new TextReader()
  })

  it('should read letters to the 0 and give where the text ended', () => {
    const store = text([0x41, 0x42, 0])
    expect(reader.read(store, 0)).toEqual({ instructions: [{ op: 'letter', values: [0x41] }, { op: 'letter', values: [0x42] }], end: 3 })
  })

  it('should read operands high byte first, a signed byte signed', () => {
    const store = text([4, 0x01, 0x20, 0x30, 7, 0x00, 0x08, 0xfe, 0])
    expect(reader.read(store, 0).instructions).toEqual([{ op: 'setPlace', values: [0x120, 0x30] }, { op: 'move', values: [8, -2] }])
  })

  it('should read a font\'s name as a long', () => {
    const store = text([16, 0x00, 0x03, 0x12, 0x34, 0])
    expect(reader.read(store, 0).instructions).toEqual([{ op: 'font', values: [0x31234] }])
  })

  it('should give the code after the hook, and read a code with no meaning as none', () => {
    const store = text([28, 0x41, 1, 9, 0])
    expect(reader.read(store, 0)).toEqual({ instructions: [{ op: 'hook', values: [0x41] }, { op: 'none', values: [] }, { op: 'newLine', values: [] }], end: 5 })
  })

  it('should step one instruction at a time, the end not passed', () => {
    const store = text([3, 0x10, 0])
    expect(reader.next(store, 0)).toEqual({ op: 'setY', values: [0x10], next: 2 })
    expect(reader.next(store, 2)).toEqual({ op: 'end', values: [], next: 3 })
  })
})
