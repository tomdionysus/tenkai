import { describe, it, expect } from 'vitest'
import { Ship } from '../tools/original/Ship.ts'

describe('Ship', () => {
  it('should start with its lists their lengths, filled with nought', () => {
    const s = new Ship()
    for (const [k, n] of Object.entries(Ship.LISTS)) expect(s[k as keyof typeof Ship.LISTS]).toEqual(new Array(n).fill(0))
  })

  it('should wrap its words at 16 bits', () => {
    const s = new Ship()
    s.hum = 0x12345
    expect(s.hum).toBe(0x2345)
    s.robotsLeft = -1
    expect(s.robotsLeft).toBe(0xffff)
  })

  it('should keep its places as unsigned longs', () => {
    const s = new Ship()
    s.record = -1
    expect(s.record).toBe(0xffffffff)
    s.furniture = 0x123456789
    expect(s.furniture).toBe(0x23456789)
  })

  it('should give the start points as its first table', () => {
    const s = new Ship({ tables: [0x100, 0x200, 0, 0, 0, 0] })
    expect(s.starts).toBe(0x100)
  })

  it('should give the raiders and their clock signed', () => {
    const s = new Ship({ raiders: 0xffff, raiderClock: 0x8000 })
    expect(s.raidersSigned).toBe(-1)
    expect(s.raiderClockSigned).toBe(-0x8000)
    s.raiders = 3
    expect(s.raidersSigned).toBe(3)
  })

  it('should count a robot off its deck and the ship when it ends', () => {
    const robots = new Array(16).fill(0)
    robots[2] = 5
    const s = new Ship({ robots, robotsLeft: 20 })
    s.robotEnded(2)
    expect(s.robots[2]).toBe(4)
    expect(s.robotsLeft).toBe(19)
  })

  it('should wrap a deck\'s count and the ship\'s below nought', () => {
    const s = new Ship()
    s.robotEnded(0)
    expect(s.robots[0]).toBe(0xffff)
    expect(s.robotsLeft).toBe(0xffff)
  })

  it('should copy the lists it is given and gives', () => {
    const names = new Array(16).fill(7)
    const s = new Ship({ names })
    s.names[0] = 1
    expect(names[0]).toBe(7)
    s.values().names[1] = 1
    expect(s.names[1]).toBe(7)
  })

  it('should give back the same values when made from its values', () => {
    const s = new Ship({ palette: 3, band: 0x40, record: 0x12345, deckRecord: 0x23456, hum: 9, waypointCount: 4 })
    s.heights[3] = 0x500
    s.lists[1] = 0x8888
    expect(new Ship(s.values()).values()).toEqual(s.values())
  })
})
