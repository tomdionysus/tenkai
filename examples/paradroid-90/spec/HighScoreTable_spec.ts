import { describe, it, expect } from 'vitest'
import { HighScoreTable } from '../common/HighScoreTable.ts'

describe('HighScoreTable', () => {
  const table = () => new HighScoreTable([10, 20, 30, 40, 50].map((score, i) => ({ score, ship: i + 1, letters: [0x41 + i, 0x41, 0x41], rest: 0 })))
  const scores = (t: HighScoreTable) => t.entries.map((e) => e.score)

  it('should hold five entries', () => {
    expect(HighScoreTable.ENTRIES).toBe(5)
  })

  it('should fill in an entry\'s missing fields', () => {
    expect(HighScoreTable.entry({})).toEqual({ score: 0, ship: 0, letters: [0, 0, 0], rest: 0 })
  })

  it('should give the lowest entry first', () => {
    expect(table().lowest.score).toBe(10)
  })

  it('should count the entries a score beats', () => {
    const t = table()
    expect(t.beats(5)).toBe(0)
    expect(t.beats(10)).toBe(0)
    expect(t.beats(11)).toBe(1)
    expect(t.beats(35)).toBe(3)
    expect(t.beats(1000)).toBe(5)
  })

  it('should put an entered score in order, in the lowest\'s place', () => {
    const t = table()
    const lowest = t.lowest
    const entry = t.enter(35, 7, t.beats(35))
    expect(entry).toBe(lowest)
    expect(entry.score).toBe(35)
    expect(entry.ship).toBe(7)
    expect(scores(t)).toEqual([20, 30, 35, 40, 50])
  })

  it('should put a score that beats every entry at the top', () => {
    const t = table()
    t.enter(60, 1, t.beats(60))
    expect(scores(t)).toEqual([20, 30, 40, 50, 60])
  })

  it('should put a score that beats only the lowest in its place', () => {
    const t = table()
    t.enter(15, 1, t.beats(15))
    expect(scores(t)).toEqual([15, 20, 30, 40, 50])
  })

  it('should keep the entry\'s letters for the player to set', () => {
    const t = table()
    const entry = t.enter(45, 2, t.beats(45))
    expect(entry.letters).toEqual([0x41, 0x41, 0x41])
  })

  it('should give the entries highest first, leaving its own order alone', () => {
    const t = table()
    expect(t.highestFirst().map((e) => e.score)).toEqual([50, 40, 30, 20, 10])
    expect(scores(t)).toEqual([10, 20, 30, 40, 50])
  })

  it('should give copies of its entries', () => {
    const t = table()
    const v = t.values()
    v[0].letters[0] = 0
    v[0].score = 99
    expect(t.entries[0].letters[0]).toBe(0x41)
    expect(t.entries[0].score).toBe(10)
  })

  it('should give back the same values when made from its values', () => {
    const t = table()
    expect(new HighScoreTable(t.values()).values()).toEqual(t.values())
  })
})
