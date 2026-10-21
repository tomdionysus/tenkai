import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalMobs } from '../tools/original/OriginalMobs.ts'
import { MobLayout } from '../tools/original/MobLayout.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import { Mob } from '../tools/original/Mob.ts'
import { FurnitureGroup } from '../tools/original/FurnitureGroup.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

// The furniture groups' records, as the original keeps them
const GROUPS = 0x6d68
const GROUP_SIZE = 26

describe('OriginalMobs', () => {
  it('should decode a record\'s fields from the original\'s memory', () => {
    const memory = new Memory()
    memory.setWord(0x1000 + names.field('kind'), 0x55)
    memory.setLong(0x1000 + names.field('x'), 0x00108000)
    const v = new OriginalMobs({ memory, names }).decode(MobLayout.of(names.fields), 0x1000)
    expect(v.kind).toBe(0x55)
    expect(v.x).toBe(0x00108000)
  })

  let memory: Memory
  let reader: OriginalMobs

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalMobs({ memory, names })
    // An empty claimed ring names its own head, as the original's does
    memory.setLong(names.at('claimedGroups'), names.at('claimedGroups'))
  })

  const first = 0x8000
  const second = 0x8100

  beforeEach(() => {
    memory.setLong(names.at('objects'), first)
    memory.setLong(first, second)
    memory.setLong(second, 0)
    memory.setLong(first + 0x0c, second) // parent
    memory.setLong(first + 0x98, 0x12346) // linked: no record there
    memory.setLong(second + 0x98, names.at('objects')) // linked to the list's head
    memory.setLong(second + 0x0c, GROUPS + 2 * GROUP_SIZE) // a furniture group
    memory.setWord(first + names.field('kind'), 7)
    memory.setLong(names.at('marked'), first)
    memory.setLong(names.at('bands') + 4, second)
    memory.setLong(names.at('slots') + 8, first)
    memory.setLong(names.at('linkCursor'), first)
    memory.setWord(names.at('objectCount'), 2)
  })

  it('should find the records along the lists and resolve their references', () => {
    const mobs = reader.read()
    const list = mobs.list('objects')
    expect(list.length).toBe(2)
    expect(list[0]).toEqual(expect.any(Mob))
    expect(list[0].kind).toBe(7)
    expect(list[0].next).toBe(list[1])
    expect(list[0].parent).toBe(list[1])
    expect(list[1].next).toBe(null)
    expect(list[1].linked).toBe(mobs.objects)
  })

  it('should keep an address that names no record as a number and a furniture group\'s as the group', () => {
    const [a, b] = reader.read().list('objects')
    expect(a.linked).toBe(0x12346)
    expect(b.parent).toEqual(expect.any(FurnitureGroup))
    expect((b.parent as FurnitureGroup).index).toBe(2)
  })

  it('should place the marked mobs, the bands, the slots, the cursor and the count', () => {
    const mobs = reader.read()
    const [a, b] = mobs.list('objects')
    expect(mobs.droid).toBe(a)
    expect(mobs.marked[1]).toBe(null)
    expect(mobs.bands[1].bandNext).toBe(b)
    expect(mobs.slots[2]).toBe(a)
    expect(mobs.cursor).toBe(a)
    expect(mobs.count).toBe(2)
    expect(mobs.transferScreen).toBe(null)
  })
})
