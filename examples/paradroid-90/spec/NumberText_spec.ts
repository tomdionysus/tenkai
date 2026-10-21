import { describe, it, expect, beforeEach } from 'vitest'
import { NumberText } from '../common/NumberText.ts'
import type { Texts } from '../common/Texts.ts'

describe('NumberText', () => {
  let codes: Record<string, number>
  let numbers: NumberText

  beforeEach(() => {
    codes = {}
    // The fake stands in for the texts
    numbers = new NumberText({ setCode: (name: string, at: number, v: number) => { codes[name + ':' + at] = v } } as unknown as Texts)
  })

  const written = (at: number, n = 5, name = 'number') => Array.from({ length: n }, (_, i) => codes[name + ':' + (at + i)])

  it('should write five digits with leading noughts as the given character', () => {
    numbers.write(123, 0x20, 'number', 0x100)
    expect(written(0x100)).toEqual([0x20, 0x20, 0x31, 0x32, 0x33])
  })

  it('should write noughts after the first digit as digits', () => {
    numbers.write(10203, 0x20, 'number', 0)
    expect(written(0)).toEqual([0x31, 0x30, 0x32, 0x30, 0x33])
  })

  it('should always write the last digit, even for nought', () => {
    numbers.write(0, 0x2e, 'number', 0)
    expect(written(0)).toEqual([0x2e, 0x2e, 0x2e, 0x2e, 0x30])
  })

  it('should take the value as a word', () => {
    numbers.write(0x10000 + 42, 0x20, 'number', 0)
    expect(written(0)).toEqual([0x20, 0x20, 0x20, 0x34, 0x32])
  })

  it('should write noughts as digits when the lead is nought', () => {
    numbers.write(7, 0x30, 'number', 0)
    expect(written(0)).toEqual([0x30, 0x30, 0x30, 0x30, 0x37])
  })

  it('should write nothing past the fifth character', () => {
    numbers.write(65535, 0x20, 'number', 0)
    expect(written(0, 6)).toEqual([0x36, 0x35, 0x35, 0x33, 0x35, undefined])
  })
})
