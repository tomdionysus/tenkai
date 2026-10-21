// The things on the screen taking their turns, one after another each pass, in the original's order: a thing made
// by the game goes first (from the next pass), a thing's child goes straight after it (and takes its turn in the
// same pass), and a deck's robots and furniture wait as spares until the deck takes them in, after itself. The
// order matters: things draw random numbers in their turns, so the same order draws the same numbers. A thing's
// animation steps at the end of its turn. They are drawn band by band (by depth), each band's in the reverse of
// their turns' order, as the original bands them.

import type { Thing } from './Thing.ts'
import type { Contacts } from './Contacts.ts'
import type { Named } from '../../common/Named.ts'
import type { Animation } from '../../common/Animation.ts'

const BAND = 0x3c // a depth's band, of sixteen
const BANDS = 16

export class Things {
  declare contacts: Contacts | null
  declare animations: Named<Animation> | null
  declare afterPass: (() => void) | null
  declare afterTurn: ((thing: Thing) => void) | null
  declare list: Thing[]
  declare spares: Thing[]
  declare at: number
  declare aside: Thing[] | null

  /**
   * @param contacts where a thing that ends gives up its place (optional)
   * @param animations the animation lists by name (see GameTables), for the things' animations
   */
  constructor (contacts: Contacts | null = null, animations: Named<Animation> | null = null) {
    this.contacts = contacts
    this.animations = animations
    /** What follows each pass (the drawing), and each thing's turn. */
    this.afterPass = null
    this.afterTurn = null
    this.list = []
    this.spares = []
    // The turn being taken, as an index into the list (-1 between passes)
    this.at = -1
  }

  /** A thing made: it takes its turns from the next pass, before the others. */
  add<T extends Thing> (thing: T): T {
    this.list.unshift(thing)
    if (this.at >= 0) this.at++
    return thing
  }

  /** A thing's child: straight after it, its first turn in this pass. */
  addAfter<T extends Thing> (parent: Thing, child: T): T {
    const i = this.list.indexOf(parent)
    this.list.splice(i + 1, 0, child)
    if (i < this.at) this.at++
    child.parent = parent
    parent.children++
    // A child of something kept going while the deck is paused is kept too
    if (parent.kept) child.kept = true
    return child
  }

  /** A thing taken off at once (gone from the deck); its contact place given up. */
  remove (thing: Thing): void {
    const i = this.list.indexOf(thing)
    if (i < 0) return
    this.list.splice(i, 1)
    if (i <= this.at) this.at--
    thing.ended = true
    if (this.contacts) this.contacts.free(thing)
  }

  /** A thing waiting to be taken in (see `adopt`). */
  spare<T extends Thing> (thing: T): T {
    this.spares.unshift(thing)
    return thing
  }

  /** Every spare taken in after a thing, in the order they were made, as its children. */
  adopt (parent: Thing): void {
    while (this.spares.length) this.addAfter(parent, this.spares.shift() as Thing)
  }

  /** The things set aside while another screen runs its own (they take no turns), and back. */
  setAside (): void {
    this.aside = this.list
    this.list = []
  }

  back (): void {
    // Only what was set aside comes back
    this.list = this.aside as Thing[]
    this.aside = null
  }

  /** Every thing gone (a screen cleared). */
  clear (): void {
    if (this.contacts) for (const t of this.list.concat(this.spares)) this.contacts.free(t)
    this.list = []
    this.spares = []
  }

  /**
   * One pass: every thing's turn (only the kept things' while paused, which a thing may start in its turn), a thing
   * that ended taken off.
   */
  pass (paused: () => boolean = () => false): void {
    for (this.at = 0; this.at < this.list.length; this.at++) {
      const thing = this.list[this.at]
      if (!thing.kept && paused()) continue
      thing.turn()
      if (thing.ended) {
        if (this.contacts) this.contacts.free(thing)
        this.list.splice(this.at, 1)
        this.at--
      } else {
        if (thing.frames) thing.frames.advance(this.animations)
        if (this.afterTurn) this.afterTurn(thing)
      }
    }
    this.at = -1
    if (this.afterPass) this.afterPass()
  }

  /** The things in drawing order: band by band (by depth), each band's last to take its turn first. */
  drawn (): Thing[] {
    const bands = Array.from({ length: BANDS }, (): Thing[] => [])
    for (const t of this.list) bands[(t.depth & BAND) >> 2].unshift(t)
    return bands.flat()
  }

  /** The things of a kind (a class). */
  of<T extends Thing> (kind: abstract new (...args: never[]) => T): T[] { return this.list.filter((t): t is T => t instanceof kind) }
}
