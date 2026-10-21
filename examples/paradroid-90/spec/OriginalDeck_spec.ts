import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalDeck } from '../tools/original/OriginalDeck.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalDeck', () => {
  let memory: Memory
  let reader: OriginalDeck

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalDeck({ memory, names })
  })

  it('should read the map\'s cells and the overlay table, an overlay\'s cell by its place in the map', () => {
    const map = 0x40000
    memory.setLong(names.at('deckMap'), map)
    memory.setWord(map, 0x20)
    memory.setWord(map + 2, 0x10)
    memory.setWord(map + 5 * 4, 0x60)
    const e = names.at('overlays') + 0x10
    memory.setWord(e, 0x20)
    memory.setLong(e + 4, 0x1234)
    memory.setLong(e + 8, map + 5 * 4)
    memory.setByte(e + 0x0c, 0x10)
    memory.setByte(e + 0x0d, 9)
    const d = reader.read()
    expect(d.tiles.length).toBe(40 * 192)
    expect(d.tiles[0]).toBe(0x20)
    expect(d.heads[0]).toBe(0x10)
    expect(d.tiles[5]).toBe(0x60)
    expect(d.overlays[0x10]).toEqual({ next: 0x20, prev: 0, picture: 0x1234, cell: 5, flags: 0x10, rest: [9, 0, 0] })
    expect(d.overlays[0].cell).toBe(-1)
  })
})
