import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalFurniture } from '../tools/original/OriginalFurniture.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

// The furniture groups' records, as the original keeps them
const GROUPS = 0x6d68
const GROUP_SIZE = 26

describe('OriginalFurniture', () => {
  let memory: Memory
  let reader: OriginalFurniture

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalFurniture({ memory, names })
    // An empty claimed ring names its own head, as the original's does
    memory.setLong(names.at('claimedGroups'), names.at('claimedGroups'))
  })

  it('should read the groups, the free list and the claimed ring', () => {
    const group = (i: number) => GROUPS + i * GROUP_SIZE
    memory.setWord(group(1) + 0x08, 5)
    memory.setLong(group(1) + 0x16, 0x1234)
    memory.setLong(names.at('freeGroups'), group(3))
    memory.setLong(group(3), group(1))
    const head = names.at('claimedGroups')
    memory.setLong(head, group(2))
    memory.setLong(group(2), head)
    const f = reader.read()
    expect(f.groups.length).toBe(39)
    expect(f.groups[1].kind).toBe(5)
    expect(f.groups[1].places).toBe(0x1234)
    expect(f.free).toEqual([3, 1])
    expect(f.claimed).toEqual([2])
  })
})
