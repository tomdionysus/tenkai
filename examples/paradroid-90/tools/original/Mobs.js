// Every mob and where it is: the list taking turns, the spares the deck has made ready, the list set aside while
// another screen runs its own, and the parked ones (ended, waiting on their children); the link before the mob
// taking its turn; the sixteen drawing bands; the three marked mobs (the droid, another, the transfer's target); the
// 32 contact slots; the transfer screen's mob; how many there are. A mob that has claimed a furniture group has the
// group (see Furniture) for its parent.
// A list's head is a link like a mob's own: its `next` is the first.

import { MobLink } from './MobLink.js'
import { FurnitureGroup } from './FurnitureGroup.js'

const LISTS = ['objects', 'spares', 'paused', 'parked']

export class Mobs {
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

  static get LISTS () { return LISTS }

  /** The droid (the first marked mob). */
  get droid () { return this.marked[0] }

  /** The transfer's target (the third marked mob). */
  get target () { return this.marked[2] }
  set target (mob) { this.marked[2] = mob }

  /** A list's mobs, first to last. */
  list (name) {
    const out = []
    for (let o = this[name].next; o; o = o.next) out.push(o)
    return out
  }

  /** The mobs in drawing order: band by band, each band's as they were banded. */
  drawn () {
    const out = []
    for (const band of this.bands) {
      let guard = 0
      // A band's mobs from this pass (a parked mob's band link names the one before it, a link, not a mob)
      for (let o = band.bandNext; o && !(o instanceof MobLink) && guard++ < 2000; o = o.bandNext) out.push(o)
    }
    return out
  }

  /** Swaps the list taking turns with the one set aside. */
  swapLists () {
    const first = this.objects.next
    this.objects.next = this.paused.next
    this.paused.next = first
  }

  /** Empties a list (its mobs gone). */
  free (name) {
    while (this[name].next) {
      const o = this[name].next
      this[name].next = o.next
      this.count = (this.count - 1) & 0xffff
    }
  }

  /**
   * Every mob and every place, as the checks compare them: the live mobs numbered in list order, each its fields'
   * values and its references by number; the places' references the same way. A reference to a mob that has ended
   * compares as anything (the original may hold another record in its place by then).
   */
  census (owners = []) {
    const order = []
    const seen = new Set()
    const add = (o) => { if (o && typeof o === 'object' && !(o instanceof MobLink) && !seen.has(o)) { seen.add(o); order.push(o) } }
    // The live mobs: those on a list (a reference to any other names one that has ended)
    for (const name of LISTS) for (const o of this.list(name)) add(o)
    const index = new Map(order.map((o, i) => [o, i]))
    const ref = (o) => {
      if (o === null || o === undefined) return null
      if (o instanceof MobLink) return 'link:' + o.name
      if (typeof o === 'number') return 'data:' + o.toString(16)
      if (o instanceof FurnitureGroup) return 'group:' + o.index
      // A mob that has ended (a band's head left from before): the original's names whatever took its place
      return index.has(o) ? 'mob:' + index.get(o) : '..'
    }
    // A reference never set since the mob was made: the original's holds a leftover
    const own = (o, k) => o.hasSet(k) ? ref(o[k]) : '..'
    const groups = {}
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
