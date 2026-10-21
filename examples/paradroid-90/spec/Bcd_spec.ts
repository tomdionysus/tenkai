import { describe, it, expect } from 'vitest'
import { Bcd } from '../common/Bcd.ts'

describe('Bcd', () => {
  it('should make a number its BCD long', () => {
    expect(Bcd.from(0)).toBe(0)
    expect(Bcd.from(7)).toBe(7)
    expect(Bcd.from(10)).toBe(0x10)
    expect(Bcd.from(12345678)).toBe(0x12345678)
    expect(Bcd.from(99999999)).toBe(0x99999999)
  })

  it('should keep only the low eight digits', () => {
    expect(Bcd.from(123456789)).toBe(0x23456789)
  })

  it('should read a BCD long as a number', () => {
    expect(Bcd.value(0)).toBe(0)
    expect(Bcd.value(0x10)).toBe(10)
    expect(Bcd.value(0x12345678)).toBe(12345678)
  })

  it('should read a long with its top bit set', () => {
    expect(Bcd.value(0x99999999)).toBe(99999999)
    expect(Bcd.value(0x99999999 | 0)).toBe(99999999)
  })

  it('should round trip numbers of up to eight digits', () => {
    for (const n of [0, 1, 9, 42, 1000, 50505, 9876543, 99999999]) expect(Bcd.value(Bcd.from(n))).toBe(n)
  })
})
