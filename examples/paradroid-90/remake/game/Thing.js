// Something on the screen that takes a turn each pass: the droid, a robot, a shot, a door, a letter, a screen's
// decoration. Its place is in 16.16 fixed point (the whole pixel high), as the original moves things by fractions
// of a pixel. What it does over its turns is a generator (`life`), each `yield` the end of a turn; another
// behaviour can take over (`become`), as when a robot that sights the droid stops walking to attack.
//
// Its picture is the original's: a way of drawing (none, a sprite, a sprite with its shadow...), a frame from the
// frame table (a base, a turn by heading, a step from its animation), a depth band, and a clip (see `picture`). Its
// animation is stepped at the end of each of its turns (see Things).

import { Frames } from './Frames.js'

const SCREEN_DOWN = 8 // the screen's rows start this far below a view's top line
const SCREEN = { top: 8, bottom: 200, left: 0, right: 320 } // what a thing is drawn within unless it has a clip

export class Thing {
  constructor ({ x = 0, y = 0, depth = 0 } = {}) {
    this.x = x
    this.y = y
    this.depth = depth
    this.hidden = false
    this.parent = null
    this.children = 0
    this.ended = false
    this.behaviour = null
    // Contacts (see Contacts): its kind and place, its box, the kinds it watches for, what touched it and where from
    this.contactKind = 0
    this.slot = -1
    this.box = null
    this.watching = 0
    this.contacts = 0
    this.contactAngle = 0
    // Its picture: the way it is drawn (0: not drawn), its frame's base, turn and animation (or a held step)
    this.draw = 0
    this.frameBase = 0
    this.frameTurn = 0
    this.frames = null
    this.heldStep = 0
    this.colour = 0
    this.offset = 0
    this.clip = null
    /** On a deck: its place drawn on a player's view as the view stood at its last turn's end (else on the screen as it is). */
    this.onDeck = false
    this.seen = null
    /** Moving on the screen itself: where the views stood when it was first seen holds (it does not scroll). */
    this.onScreen = false
  }

  /** Its animation from now: a list (by name), from its first frame; with a base, the frame base too (no turn). */
  animate (list, base) {
    this.frames = new Frames({ list })
    if (base !== undefined) {
      this.frameBase = base
      this.frameTurn = 0
    }
  }

  /** A frame step held (no animation). */
  holdFrame (step) {
    this.frames = null
    this.heldStep = step
  }

  /** Its animation held where it is, or let go on. */
  holdAnimation () {
    if (this.frames) this.frames.hold()
  }

  resumeAnimation () {
    if (this.frames) this.frames.resume()
  }

  /** The animation's frame step (or the one held). */
  get frameStep () { return this.frames ? this.frames.step : this.heldStep }

  /** Its frame turned by its heading, for those whose frame follows it (none here). */
  turned () {}

  /** Its frame in the frame table. */
  frame () {
    this.turned()
    return (this.frameBase + this.frameTurn + this.frameStep) & 0xffff
  }

  /** The end of a turn on a deck: where each view stood (its place on their screens is fixed so, as the original's). */
  saw (views) {
    if (!this.seen) this.seen = new Map()
    for (const v of views) if (!this.onScreen || !this.seen.has(v)) this.seen.set(v, v.y)
  }

  /**
   * What the clients draw of it: [way of drawing, frame, x, y, depth, colour, clip top, bottom, left, right, offset,
   * base, step] (see remake/client/ObjectPainter), its place on the screen of a view ({ y }, its top line) when on a
   * deck; none while it is hidden or not drawn.
   */
  picture (view = null) {
    if (this.hidden || !this.draw) return null
    this.turned()
    const clip = this.clip || SCREEN
    let y = Thing.signed16(this.py)
    if (this.onDeck && view) {
      const top = this.seen && this.seen.has(view) ? this.seen.get(view) : view.y
      y = Thing.signed16(this.py - top + SCREEN_DOWN)
    }
    const step = this.frameStep
    return [this.draw, (this.frameBase + this.frameTurn + step) & 0xffff, Thing.signed16(this.px), y, this.depth, this.colour, clip.top, clip.bottom, clip.left, clip.right, Thing.signed16(this.offset), this.frameBase, step]
  }

  static signed16 (v) { return (v << 16) >> 16 }

  /** The place's whole pixels. */
  get px () { return this.x >> 16 }
  get py () { return this.y >> 16 }
  set px (v) { this.x = ((v << 16) | (this.x & 0xffff)) | 0 }
  set py (v) { this.y = ((v << 16) | (this.y & 0xffff)) | 0 }

  /** What it does, from its first turn: a generator yielding at each turn's end (none: it does nothing). */
  * life () {}

  /** Its behaviour from this turn on. */
  become (behaviour) {
    this.behaviour = behaviour
  }

  /** One turn: what touched it, if it watches for it, then what it does. */
  turn () {
    if (!this.behaviour) this.behaviour = this.life()
    const touched = this.contacts & this.watching
    if (touched) {
      this.contacts = touched
      this.touched(touched)
    }
    const b = this.behaviour
    if (b.next().done && this.behaviour === b) this.end()
  }

  /** Touched by things of the kinds it watches for (at its turn's start). */
  touched (kinds) {}

  /** Gone at the end of this turn; its parent has a child fewer. */
  end () {
    if (this.ended) return
    this.ended = true
    if (this.parent) this.parent.children--
  }

  /** Passes of doing nothing. */
  * wait (passes) {
    for (let i = 0; i < passes; i++) yield
  }
}
