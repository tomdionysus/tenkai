// Something on the screen that takes a turn each pass: the droid, a robot, a shot, a door, a letter, a screen's
// decoration. Its place is in 16.16 fixed point (the whole pixel high), as the original moves things by fractions
// of a pixel. What it does over its turns is a generator (`life`), each `yield` the end of a turn; another
// behaviour can take over (`become`), as when a robot that sights the droid stops walking to attack.
//
// Its picture is the original's: a way of drawing (none, a sprite, a sprite with its shadow...), a frame from the
// frame table (a base, a turn by heading, a step from its animation), a depth band, and a clip (see `picture`). Its
// animation is stepped at the end of each of its turns (see Things).

import { Frames } from './Frames.ts'
import type { ContactBox } from '../../common/ContactBox.ts'
import type { ClipBox } from '../../common/ClipBox.ts'
import type { Picture } from '../../common/types.ts'
import type { MoveBox, Turns, ViewLine } from './types.ts'
import type { Voyager } from './Voyager.ts'

const SCREEN_DOWN = 8 // the screen's rows start this far below a view's top line
const SCREEN = { top: 8, bottom: 200, left: 0, right: 320 } // what a thing is drawn within unless it has a clip

/** Where a thing starts: its place (16.16) and depth. */
export interface ThingPlace {
  x?: number
  y?: number
  depth?: number
}

export class Thing {
  declare x: number
  declare y: number
  declare depth: number
  declare hidden: boolean
  declare parent: Thing | null
  declare children: number
  declare ended: boolean
  declare behaviour: Turns<unknown> | null
  declare contactKind: number
  declare slot: number
  /** Its contact box (see Contacts: none for an offset with no box), or, before it has one, a box among the walls of its own. */
  declare box: ContactBox | MoveBox | null | undefined
  declare watching: number
  declare contacts: number
  declare contactAngle: number
  /** What touched it at the last test (see Contacts). */
  declare touchers?: Thing[] | null
  declare draw: number
  declare frameBase: number
  declare frameTurn: number
  declare frames: Frames | null
  declare heldStep: number
  declare colour: number
  declare offset: number
  declare clip: ClipBox | null
  declare onDeck: boolean
  declare seen: Map<ViewLine, number> | null
  declare onScreen: boolean
  /** Kept going while its deck is paused (see Things). */
  declare kept?: boolean
  /** Ending: the explosion or the end it is set for. */
  declare ending?: boolean
  // What some kinds of thing are, read wherever a thing is met: the player it is a droid of, what made it (a shot's
  // shooter, a body's droid), its side (a shot's: true the robots'), its place on the screen
  declare voyager?: Voyager
  declare shooter?: Thing
  declare droid?: Thing
  declare robots?: boolean
  declare screenX?: number
  declare screenY?: number
  /** Its frame turns with its heading. */
  declare turnsFrame?: boolean

  constructor ({ x = 0, y = 0, depth = 0 }: ThingPlace = {}) {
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
  animate (list: string, base?: number): void {
    this.frames = new Frames({ list })
    if (base !== undefined) {
      this.frameBase = base
      this.frameTurn = 0
    }
  }

  /** A frame step held (no animation). */
  holdFrame (step: number): void {
    this.frames = null
    this.heldStep = step
  }

  /** Its animation held where it is, or let go on. */
  holdAnimation (): void {
    if (this.frames) this.frames.hold()
  }

  resumeAnimation (): void {
    if (this.frames) this.frames.resume()
  }

  /** The animation's frame step (or the one held). */
  get frameStep (): number { return this.frames ? this.frames.step : this.heldStep }

  /** Its frame turned by its heading, for those whose frame follows it (none here). */
  turned (): void {}

  /** Its frame in the frame table. */
  frame (): number {
    this.turned()
    return (this.frameBase + this.frameTurn + this.frameStep) & 0xffff
  }

  /** The end of a turn on a deck: where each view stood (its place on their screens is fixed so, as the original's). */
  saw (views: Iterable<ViewLine>): void {
    if (!this.seen) this.seen = new Map()
    for (const v of views) if (!this.onScreen || !this.seen.has(v)) this.seen.set(v, v.y)
  }

  /**
   * What the clients draw of it: [way of drawing, frame, x, y, depth, colour, clip top, bottom, left, right, offset,
   * base, step] (see src/ObjectPainter), its place on the screen of a view ({ y }, its top line) when on a
   * deck; none while it is hidden or not drawn.
   */
  picture (view: ViewLine | null = null): Picture | null {
    if (this.hidden || !this.draw) return null
    this.turned()
    const clip = this.clip || SCREEN
    let y = Thing.signed16(this.py)
    if (this.onDeck && view) {
      const top = this.seen && this.seen.has(view) ? this.seen.get(view) as number : view.y
      y = Thing.signed16(this.py - top + SCREEN_DOWN)
    }
    const step = this.frameStep
    return [this.draw, (this.frameBase + this.frameTurn + step) & 0xffff, Thing.signed16(this.px), y, this.depth, this.colour, clip.top, clip.bottom, clip.left, clip.right, Thing.signed16(this.offset), this.frameBase, step]
  }

  static signed16 (v: number): number { return (v << 16) >> 16 }

  /** The place's whole pixels. */
  get px (): number { return this.x >> 16 }
  get py (): number { return this.y >> 16 }
  set px (v: number) { this.x = ((v << 16) | (this.x & 0xffff)) | 0 }
  set py (v: number) { this.y = ((v << 16) | (this.y & 0xffff)) | 0 }

  /** What it does, from its first turn: a generator yielding at each turn's end (none: it does nothing). */
  * life (): Turns {}

  /** Its behaviour from this turn on. */
  become (behaviour: Turns<unknown>): void {
    this.behaviour = behaviour
  }

  /** One turn: what touched it, if it watches for it, then what it does. */
  turn (): void {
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
  touched (kinds: number): void {}

  /** Gone at the end of this turn; its parent has a child fewer. */
  end (): void {
    if (this.ended) return
    this.ended = true
    if (this.parent) this.parent.children--
  }

  /** Passes of doing nothing. */
  * wait (passes: number): Turns {
    for (let i = 0; i < passes; i++) yield
  }
}
