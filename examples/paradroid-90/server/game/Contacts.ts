// What touches what on the deck. A thing that can be touched has a contact kind (a robot's body, the droid's, a shot
// of one side or the other with its weight, an energiser, a blast) and takes one of 32 places for it, the highest
// free one; a thing that watches for contacts has a mask of the kinds it cares about and a box. After every thing's
// turn, each watcher is told the kinds of all that touch it (boxes overlap on a grid of four pixels, across and
// down), and the direction to one of them that is solid, as the original's contact test did.

import type { ContactBox } from '../../common/ContactBox.ts'
import type { Geometry } from '../../common/Geometry.ts'
import type { Placed } from '../../common/Placed.ts'
import type { Thing } from './Thing.ts'

const PLACES = 32
const MASK_EDGE = 0xfffc // a point rounded down to the grid's edge (four pixels a square)
const SOLID = 0x1f // the kinds of a body

export class Contacts {
  declare geometry: Geometry
  declare boxes: Map<number | undefined, ContactBox>
  declare places: (Thing | null)[]
  declare shared: number

  /**
   * @param options
   * @param options.boxes the contact boxes by place (see GameTables)
   * @param options.geometry
   */
  constructor ({ boxes, geometry }: { boxes: Placed<ContactBox>, geometry: Geometry }) {
    this.geometry = geometry
    // The box table, by a box's offset from its first (as the robot classes and the scripts give them)
    this.boxes = new Map()
    const places = [...boxes.things.keys()].sort((a, b) => a - b)
    for (const p of places) this.boxes.set(p - places[0], boxes.of(p))
    this.places = new Array<Thing | null>(PLACES).fill(null)
    /** Kinds every watcher feels: the blasts that cover the deck. */
    this.shared = 0
  }

  /** Every place given up (a deck left). */
  clear (): void {
    this.places.fill(null)
    this.shared = 0
  }

  /**
   * A thing's contact kind and box (by offset): a kind takes a place if it has none; no kind gives it up. False when
   * every place is taken.
   */
  give (thing: Thing, kind: number, box: number | undefined): boolean {
    thing.contactKind = kind
    if (kind & 0xffff) {
      if (!this.take(thing)) return false
    } else this.free(thing)
    thing.box = this.boxes.get(box)
    return true
  }

  // A place for a thing with none: the highest free one
  take (thing: Thing): boolean {
    if (thing.slot >= 0) return true
    for (let k = PLACES - 1; k >= 0; k--) {
      if (!this.places[k]) {
        this.places[k] = thing
        thing.slot = k
        return true
      }
    }
    return false
  }

  /** Its place given up. */
  free (thing: Thing): void {
    if (thing.slot >= 0) this.places[thing.slot] = null
    thing.slot = -1
  }

  // A box's squares across and down: [first, last] each
  span (thing: Thing): [number, number, number, number] {
    // A thing with a box in the places has its contact box (from `give`)
    const b = thing.box as ContactBox
    const across = (((thing.px + b.across) & MASK_EDGE) << 16) >> 16
    const down = (((thing.py + b.down) & MASK_EDGE) << 16) >> 16
    return [across, across + b.acrossCount * 4, down, down + b.downCount * 4]
  }

  /** After a pass: every watcher told what touches it (the kinds, and the things themselves in `touchers`). */
  test (things: Thing[]): void {
    for (const t of things) {
      if (!t.watching) { t.contacts = 0; continue }
      let found = 0
      t.touchers = null
      if (t.box) {
        const [a0, a1, d0, d1] = this.span(t)
        const own = t.contactKind & SOLID
        for (let k = PLACES - 1; k >= 0; k--) {
          const other = this.places[k]
          if (!other || other === t || !other.box || other.ended) continue
          const [b0, b1, e0, e1] = this.span(other)
          if (b1 < a0 || b0 > a1 || e1 < d0 || e0 > d1) continue
          if (own && (other.contactKind & SOLID)) t.contactAngle = this.geometry.angleTo(t.px - other.px, t.py - other.py)
          found |= other.contactKind
          if (!t.touchers) t.touchers = []
          t.touchers.push(other)
        }
      }
      t.contacts = (found | this.shared) & 0xffff
    }
  }
}
