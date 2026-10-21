// Every mob and where it is: the list taking turns, the spares the deck has made ready, the list set aside while
// another screen runs its own, and the parked ones (ended, waiting on their children); the link before the mob
// taking its turn; the sixteen drawing bands; the three marked mobs (the droid, another, the transfer's target); the
// 32 contact slots; the transfer screen's mob; how many there are. A mob that has claimed a furniture group has the
// group (see Furniture) for its parent.
// A list's head is a link like a mob's own: its `next` is the first.

import { MobLink } from './MobLink.ts'
import { FurnitureGroup } from './FurnitureGroup.ts'
import type { Mob, MobReference } from './Mob.ts'

/** A list of mobs, by its name. */
export type MobListName = 'objects' | 'spares' | 'paused' | 'parked'

/** A mob's references in the census: a mob's number, a link's or group's name, data's place, or anything. */
export type CensusRef = string | null

/** Every mob and every place, as the checks compare them (see `census`). */
export interface MobsCensus {
  mobs: { fields: string, next: CensusRef, bandNext: CensusRef, parent: CensusRef, linked: CensusRef }[]
  bands: CensusRef[]
  lists: Record<string, CensusRef>
  cursor: CensusRef
  marked: CensusRef[]
  slots: CensusRef[]
  transferScreen: CensusRef
  count: number
  groups: Record<string, CensusRef>
}

const LISTS = ['objects', 'spares', 'paused', 'parked'] as const satisfies readonly MobListName[]

export class Mobs {
  declare objects: MobLink
  declare spares: MobLink
  declare paused: MobLink
  declare parked: MobLink
  declare cursor: MobReference
  declare bands: MobLink[]
  declare marked: MobReference[]
  declare slots: MobReference[]
  declare transferScreen: MobReference
  declare count: number

  constructor () {
    this.objects = new MobLink('objects')
    this.spares = new MobLink('spares')
    this.paused = new MobLink('paused')
    this.parked = new MobLink('parked')
    this.cursor = this.objects
    this.bands = Array.from({ length: 16 }, (_, i) => new MobLink('band' + i))
    this.marked = [null, null, null]
    this.slots = new Array(32).fill(null)
    this.transferScreen = null
    this.count = 0
  }

  static get LISTS (): readonly MobListName[] { return LISTS }

  /** The droid (the first marked mob). */
  get droid (): MobReference { return this.marked[0] }

  /** The transfer's target (the third marked mob). */
  get target (): MobReference { return this.marked[2] }
  set target (mob: MobReference) { this.marked[2] = mob }

  /** A list's mobs, first to last. */
  list (name: MobListName): Mob[] {
    const out: Mob[] = []
    // A list's links are mobs, to its end
    for (let o = this[name].next as Mob | null; o; o = o.next as Mob | null) out.push(o)
    return out
  }

  /** The mobs in drawing order: band by band, each band's as they were banded. */
  drawn (): Mob[] {
    const out: Mob[] = []
    for (const band of this.bands) {
      let guard = 0
      // A band's mobs from this pass (a parked mob's band link names the one before it, a link, not a mob)
      for (let o = band.bandNext as Mob | MobLink | null; o && !(o instanceof MobLink) && guard++ < 2000; o = o.bandNext as Mob | MobLink | null) out.push(o)
    }
    return out
  }

  /** Swaps the list taking turns with the one set aside. */
  swapLists (): void {
    const first = this.objects.next
    this.objects.next = this.paused.next
    this.paused.next = first
  }

  /** Empties a list (its mobs gone). */
  free (name: MobListName): void {
    while (this[name].next) {
      const o = this[name].next as Mob
      this[name].next = o.next
      this.count = (this.count - 1) & 0xffff
    }
  }

  /**
   * Every mob and every place, as the checks compare them: the live mobs numbered in list order, each its fields'
   * values and its references by number; the places' references the same way. A reference to a mob that has ended
   * compares as anything (the original may hold another record in its place by then).
   */
  census (owners: [number, MobReference][] = []): MobsCensus {
    const order: Mob[] = []
    const seen = new Set<Mob>()
    const add = (o: Mob): void => { if (o && typeof o === 'object' && !(o instanceof MobLink) && !seen.has(o)) { seen.add(o); order.push(o) } }
    // The live mobs: those on a list (a reference to any other names one that has ended)
    for (const name of LISTS) for (const o of this.list(name)) add(o)
    const index = new Map(order.map((o, i) => [o, i]))
    const ref = (o: MobReference | undefined): CensusRef => {
      if (o === null || o === undefined) return null
      if (o instanceof MobLink) return 'link:' + o.name
      if (typeof o === 'number') return 'data:' + o.toString(16)
      if (o instanceof FurnitureGroup) return 'group:' + o.index
      // A mob that has ended (a band's head left from before): the original's names whatever took its place
      return index.has(o) ? 'mob:' + index.get(o) : '..'
    }
    // A reference never set since the mob was made: the original's holds a leftover
    const own = (o: Mob, k: 'next' | 'bandNext' | 'parent' | 'linked'): CensusRef => o.hasSet(k) ? ref(o[k]) : '..'
    const groups: Record<string, CensusRef> = {}
    for (const [g, o] of owners) groups[g] = ref(o)
    return {
      mobs: order.map((o) => ({
        fields: o.record(),
        next: own(o, 'next'),
        bandNext: own(o, 'bandNext'),
        parent: own(o, 'parent'),
        linked: own(o, 'linked')
      })),
      bands: this.bands.map((b) => ref(b.bandNext)),
      lists: Object.fromEntries(LISTS.map((n) => [n, ref(this[n].next)])),
      cursor: ref(this.cursor),
      marked: this.marked.map(ref),
      slots: this.slots.map(ref),
      transferScreen: ref(this.transferScreen),
      count: this.count,
      groups
    }
  }
}
