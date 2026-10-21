// The furniture groups where the original keeps them (see Furniture): 39 records of 26 bytes from $6D68, a link
// first, and the free list and claimed ring through them.

import { OriginalPart } from './OriginalPart.ts'

import type { FurnitureGroupValues, FurnitureState } from '../../common/types.ts'

const GROUPS = 0x6d68
const SIZE = 26
const COUNT = 39
// A group's fields: its link first, then these
const FIELDS = { kind: 0x08, mark: 0x0a, owner: 0x0c, kept: 0x10, first: 0x12, count: 0x14, places: 0x16 }

export class OriginalFurniture extends OriginalPart {
  /** Where the records begin and end. */
  static get START (): number { return GROUPS }
  static get END (): number { return GROUPS + SIZE * COUNT }

  /** The group a record's address is, or -1. */
  static index (address: number): number {
    return address >= GROUPS && address < OriginalFurniture.END && (address - GROUPS) % SIZE === 0 ? (address - GROUPS) / SIZE : -1
  }

  /** The address of a group's owner field. */
  static ownerAt (index: number): number { return GROUPS + index * SIZE + FIELDS.owner }

  /** Each record's fields, the free list's order and the claimed ring's. */
  read (): FurnitureState {
    const m = this.memory
    const index = (a: number): number => (a - GROUPS) / SIZE
    const groups: FurnitureGroupValues[] = []
    for (let i = 0; i < COUNT; i++) {
      const a = GROUPS + i * SIZE
      const f = FIELDS
      groups.push({ kind: m.word(a + f.kind), mark: m.word(a + f.mark), kept: m.word(a + f.kept), first: m.word(a + f.first), count: m.word(a + f.count), places: m.long(a + f.places) })
    }
    const free: number[] = []
    for (let g = m.long(this.at('freeGroups')); g && free.length < COUNT; g = m.long(g)) free.push(index(g))
    const head = this.at('claimedGroups')
    const claimed: number[] = []
    for (let g = m.long(head); g !== head && claimed.length < COUNT; g = m.long(g)) claimed.push(index(g))
    return { groups, free, claimed }
  }
}
