import { describe, it, expect } from 'vitest'
import { Player } from '../common/Player.js'

describe('Player', () => {
  it('should start with every field nought', () => {
    const p = new Player()
    for (const v of Object.values(p.values())) expect(v).toBe(0)
  })

  it('should wrap its words at 16 bits', () => {
    const p = new Player()
    p.energy = 0x12345
    expect(p.energy).toBe(0x2345)
    p.energy = -1
    expect(p.energy).toBe(0xffff)
  })

  it('should wrap its bytes at 8 bits', () => {
    const p = new Player()
    p.shipBit = 0x1ff
    expect(p.shipBit).toBe(0xff)
    p.shipBitDone = 0x100
    expect(p.shipBitDone).toBe(0)
  })

  it('should not wrap the score', () => {
    const p = new Player({ score: 1234567 })
    expect(p.score).toBe(1234567)
  })

  it('should count the score up to at most 99,999,999', () => {
    const p = new Player({ score: 99999990 })
    p.addScore(5)
    expect(p.score).toBe(99999995)
    p.addScore(100)
    expect(p.score).toBe(99999999)
  })

  it('should give the score in binary-coded decimal', () => {
    expect(new Player({ score: 12345678 }).scoreBCD).toBe(0x12345678)
    expect(new Player({ score: 0 }).scoreBCD).toBe(0)
    expect(new Player({ score: 99999999 }).scoreBCD).toBe(0x99999999)
  })

  it('should keep the lift deck in the low byte of the deck change', () => {
    const p = new Player({ deckChange: 0x1234 })
    expect(p.liftDeck).toBe(0x34)
    p.liftDeck = 0x1ab
    expect(p.deckChange).toBe(0x12ab)
  })

  it('should keep the arrival facing in the low byte of the arrival heading', () => {
    const p = new Player({ arriveHeading: 0xabcd })
    expect(p.arriveFacing).toBe(0xcd)
    p.arriveFacing = 0x10
    expect(p.arriveHeading).toBe(0xab10)
  })

  it('should set only the fields given on reset', () => {
    const p = new Player({ energy: 5, alert: 2 })
    p.reset({ energy: 9 })
    expect(p.energy).toBe(9)
    expect(p.alert).toBe(2)
  })

  it('should begin a new game from the template on the ship the game starts on', () => {
    const p = new Player({ score: 500, robotHits: 3 }, { score: 0, energy: 100, maxEnergy: 100 })
    p.newGame(4, 2)
    expect(p.score).toBe(0)
    expect(p.energy).toBe(100)
    expect(p.maxEnergy).toBe(100)
    expect(p.inputDevice).toBe(2)
    expect(p.shipsBefore).toBe(4)
    expect(p.ship).toBe(3)
  })

  it('should give back the same values when made from its values', () => {
    const p = new Player({ score: 4321, lift: 3, energy: 0x8000, form: 7, shipBit: 0x40, raidersDestroyed: 12 })
    expect(new Player(p.values()).values()).toEqual(p.values())
  })

  it('should name every field it gives in values', () => {
    expect(Player.fields.slice().sort()).toEqual(Object.keys(new Player().values()).sort())
  })
})
