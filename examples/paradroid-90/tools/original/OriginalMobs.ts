// Every mob and where it is, read off the original's memory (see Mobs): the records found from the lists' heads, the
// bands, the marked mobs, the contact slots, the transfer screen and the claimed furniture groups' owners, each
// record's references resolved to the mob or list head they name (any other address kept as a number: memory that
// once held a record).

import { OriginalPart } from './OriginalPart.ts'
import { OriginalFurniture } from './OriginalFurniture.ts'
import { Mob } from './Mob.ts'
import { MobLayout } from './MobLayout.ts'
import { Mobs } from './Mobs.ts'
import { Furniture } from './Furniture.ts'

// The most records a list walk follows, so a broken list cannot hang it
const LIST_GUARD = 4000
// The marked mobs, the contact slots and the bands, a long each
const MARKED = 3
const SLOTS = 32
const BANDS = 16
import type { MobLayout as Layout } from './MobLayout.ts'
import type { MobLink } from './MobLink.ts'
import type { MobReference } from './Mob.ts'

const LIST_HEADS = ['objects', 'spareObjects', 'pausedObjects', 'parkedObjects']

export class OriginalMobs extends OriginalPart {
  /**
   * @param furniture the groups, whose owners are set (the original's own, when not given)
   */
  read (furniture = new Furniture(new OriginalFurniture(this).read())): Mobs {
    const m = this.memory
    const mobs = new Mobs()
    const lists = [mobs.objects, mobs.spares, mobs.paused, mobs.parked]
    const heads: Record<number, MobLink> = Object.fromEntries(LIST_HEADS.map((h, i) => [this.at(h), lists[i]]))
    const records = new Map<number, Mob>()
    const layout = MobLayout.of(this.names.fields)
    const record = (a: number): void => {
      if (!a || heads[a] || records.has(a)) return
      records.set(a, Mob.of(this.names.fields, this.decode(layout, a)))
    }
    for (const head of LIST_HEADS) {
      let guard = 0
      for (let a = m.long(this.at(head)); a && guard++ < LIST_GUARD; a = m.long(a)) record(a)
    }
    const slot = (a: number): number => { record(a); return a }
    const longs = (place: string, n: number): number[] => Array.from({ length: n }, (_, i) => slot(m.long(this.at(place) + i * 4)))
    const marked = longs('marked', MARKED)
    const slots = longs('slots', SLOTS)
    const bands = longs('bands', BANDS)
    const screen = slot(m.long(this.at('transferScreen')))
    const group = (v: number): MobReference => {
      const i = OriginalFurniture.index(v)
      return i < 0 ? null : furniture.groups[i]
    }
    const resolve = (v: number): MobReference => v === 0 ? null : heads[v] || records.get(v) || group(v) || v
    for (const [a, o] of records) {
      for (const [off, name] of Object.entries(MobLayout.REFERENCES)) o[name] = resolve(m.long(a + Number(off)))
    }
    LIST_HEADS.forEach((h, i) => { lists[i].next = resolve(m.long(this.at(h))) })
    mobs.cursor = resolve(m.long(this.at('linkCursor')))
    bands.forEach((a, i) => { mobs.bands[i].bandNext = resolve(a) })
    mobs.marked = marked.map(resolve)
    mobs.slots = slots.map(resolve)
    mobs.transferScreen = resolve(screen)
    mobs.count = m.word(this.at('objectCount'))
    for (const g of furniture.claimed) g.owner = records.get(m.long(OriginalFurniture.ownerAt(g.index))) || null
    return mobs
  }

  // A record's number fields, read from the original's memory by the record's layout
  decode (layout: Layout, at: number): Record<string, number> {
    const out: Record<string, number> = {}
    for (const f of layout.fields.values()) {
      if (f.reference) continue
      let v = 0
      for (let k = 0; k < f.size; k++) v = v * 256 + this.memory.byte(at + f.offset + k)
      out[f.name] = v
    }
    return out
  }
}
