// The things on the screen taking their turns, one after another each pass, in the original's order: a thing made
// by the game goes first (from the next pass), a thing's child goes straight after it (and takes its turn in the
// same pass), and a deck's robots and furniture wait as spares until the deck takes them in, after itself. The
// order matters: things draw random numbers in their turns, so the same order draws the same numbers. A thing's
// animation steps at the end of its turn. They are drawn band by band (by depth), each band's in the reverse of
// their turns' order, as the original bands them.

const BAND = 0x3c // a depth's band, of sixteen
const BANDS = 16

export class Things {
  /**
   * @param {Contacts} contacts where a thing that ends gives up its place (optional)
   * @param {object} animations the animation lists by name (see GameTables), for the things' animations
   */
  constructor (contacts = null, animations = null) {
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
  add (thing) {
    this.list.unshift(thing)
    if (this.at >= 0) this.at++
    return thing
  }

  /** A thing's child: straight after it, its first turn in this pass. */
  addAfter (parent, child) {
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
  remove (thing) {
    const i = this.list.indexOf(thing)
    if (i < 0) return
    this.list.splice(i, 1)
    if (i <= this.at) this.at--
    thing.ended = true
    if (this.contacts) this.contacts.free(thing)
  }

  /** A thing waiting to be taken in (see `adopt`). */
  spare (thing) {
    this.spares.unshift(thing)
    return thing
  }

  /** Every spare taken in after a thing, in the order they were made, as its children. */
  adopt (parent) {
    while (this.spares.length) this.addAfter(parent, this.spares.shift())
  }

  /** The things set aside while another screen runs its own (they take no turns), and back. */
  setAside () {
    this.aside = this.list
    this.list = []
  }

  back () {
    this.list = this.aside
    this.aside = null
  }

  /** Every thing gone (a screen cleared). */
  clear () {
    if (this.contacts) for (const t of this.list.concat(this.spares)) this.contacts.free(t)
    this.list = []
    this.spares = []
  }

  /**
   * One pass: every thing's turn (only the kept things' while paused, which a thing may start in its turn), a thing
   * that ended taken off.
   */
  pass (paused = () => false) {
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
  drawn () {
    const bands = Array.from({ length: BANDS }, () => [])
    for (const t of this.list) bands[(t.depth & BAND) >> 2].unshift(t)
    return bands.flat()
  }

  /** The things of a kind (a class). */
  of (kind) { return this.list.filter((t) => t instanceof kind) }
}
