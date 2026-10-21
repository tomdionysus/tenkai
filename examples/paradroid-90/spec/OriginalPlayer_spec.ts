import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalPlayer } from '../tools/original/OriginalPlayer.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalPlayer', () => {
  let memory: Memory
  let reader: OriginalPlayer

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalPlayer({ memory, names })
  })

  it('should read the score as BCD, the lift as a long, the ship bits as bytes and the rest as words', () => {
    const record = names.at('playerRecord')
    const field = (n: string) => record + names.in('player', n)
    memory.setLong(field('score'), 0x00012345)
    memory.setWord(field('energy'), 100)
    memory.setLong(field('lift'), 0x31234)
    memory.setByte(field('shipBit'), 2)
    memory.setByte(field('shipBitDone'), 3)
    const p = reader.read()
    expect(p.score).toBe(12345)
    expect(p.energy).toBe(100)
    expect(p.lift).toBe(0x31234)
    expect(p.shipBit).toBe(2)
    expect(p.shipBitDone).toBe(3)
    expect(p.deck).toBe(0)
  })

  it('should write the player back as it reads it', () => {
    const values = reader.read()
    values.score = 4321
    values.lift = 0x1000
    values.alert = 2
    values.shipBit = 5
    reader.write(values)
    expect(reader.read()).toEqual(values)
  })

  it('should read the init list: longs by inverted offsets, words, and a word over the two ship bytes', () => {
    let at = names.at('playerTemplate')
    const word = (v: number) => { memory.setWord(at, v); at += 2 }
    const long = (v: number) => { memory.setLong(at, v); at += 4 }
    word(~0 & 0xffff); long(0x1500) // the score, in BCD
    word(~names.in('player', 'lift') & 0xffff); long(0x40)
    word(names.in('player', 'energy')); word(128)
    word(names.in('player', 'shipBit')); word(0x0203)
    word(0x36) // the record's size ends the list
    expect(reader.template()).toEqual({ score: 1500, lift: 0x40, energy: 128, shipBit: 2, shipBitDone: 3 })
  })

  it('should refuse a word at an offset the player record does not name', () => {
    memory.setWord(names.at('playerTemplate'), 1)
    expect(() => reader.template()).toThrow(/unknown word/)
  })
})
