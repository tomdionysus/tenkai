import { describe, it, expect } from 'vitest'
import { LiftStops } from '../common/LiftStops.ts'
import { Memory } from '../tools/original/Memory.ts'
import { LiftStopsReader } from '../tools/original/LiftStopsReader.ts'

describe('LiftStops', () => {
  const at = 0x3000
  const memory = () => {
    const m = new Memory()
    const bytes = [
      9, 8, 7, 6,
      0, 1, 2, 3,
      0, 1, 4, 5,
      1, 2, 6, 7,
      2, 3, 8, 9,
      0x80, 0, 0, 0
    ]
    bytes.forEach((b, i) => m.setByte(at - 4 + i, b))
    return m
  }

  it('should count the stops to the end', () => {
    const s = LiftStopsReader.read(memory(), at)
    expect(s.at).toBe(at)
    expect(s.count).toBe(4)
  })

  it('should give four bytes a stop', () => {
    expect(LiftStops.SIZE).toBe(4)
  })

  it('should give a stop\'s lift, deck, row and column', () => {
    const s = LiftStopsReader.read(memory(), at)
    expect(s.lift(at + 8)).toBe(1)
    expect(s.deck(at + 8)).toBe(2)
    expect(s.row(at + 8)).toBe(6)
    expect(s.column(at + 8)).toBe(7)
  })

  it('should give the start points\' length', () => {
    expect(LiftStopsReader.read(memory(), at).startsLength).toBe(8)
  })

  it('should read the stop before the list', () => {
    const s = LiftStopsReader.read(memory(), at)
    expect(s.from).toBe(at - 4)
    expect(s.lift(at - 4)).toBe(9)
    expect(s.column(at - 4)).toBe(6)
  })

  it('should read the end after the list', () => {
    const s = LiftStopsReader.read(memory(), at)
    expect(s.lift(at + 16)).toBe(0x80)
    expect(s.deck(at + 16)).toBe(0)
  })

  it('should find a stop by its deck, row and column', () => {
    const s = LiftStopsReader.read(memory(), at)
    expect(s.find((2 << 16) | (6 << 8) | 7)).toBe(at + 8)
    expect(s.find((3 << 16) | (8 << 8) | 9)).toBe(at + 12)
  })

  it('should find a start point', () => {
    expect(LiftStopsReader.read(memory(), at).find((1 << 16) | (4 << 8) | 5)).toBe(at + 4)
  })

  it('should find a stop ignoring the place\'s top byte', () => {
    expect(LiftStopsReader.read(memory(), at).find(0xff020607)).toBe(at + 8)
  })

  it('should give 0 for a place with no stop', () => {
    const s = LiftStopsReader.read(memory(), at)
    expect(s.find((9 << 16) | (9 << 8) | 9)).toBe(0)
    expect(s.find((8 << 16) | (7 << 8) | 6)).toBe(0)
  })
})
