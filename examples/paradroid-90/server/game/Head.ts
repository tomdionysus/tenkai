// A robot's head: a turret on top of it. Most heads sweep their gaze through a pattern of aims while the robot
// patrols and track the droid while the robot attacks; where the head looks is where the robot sees from (its heading
// added to the body's), so a sweeping head widens what the robot sees. Two are guns of their own: the 821's looks for
// the droid itself and fires the class's turret weapon; the 729's follows the droid whenever it shows and answers its
// fire.
//
// When its robot ends, a head ends with it, flies off (some robots' heads, as they go berserk) or, the 729's,
// explodes where it is.

import { Thing } from './Thing.ts'
import type { Robot } from './Robot.ts'
import type { Deck } from './Deck.ts'
import type { Turns } from './types.ts'

/** A head's kind. */
export type HeadKind = 'sweep' | 'burst' | 'gun' | 'emplacement'

/** A head's picture: its frame base, and its frame from the headings turned by `add`, shifted down by `shift`. */
export interface HeadLook {
  frameBase: number
  add: number
  shift: number
  draw?: number
}

/** A head as the robots' table gives it. */
export interface HeadRules {
  kind?: HeadKind
  sweep?: [number, number][]
  rate: number
  engaged?: number
  place?: number
  atEnd?: 'ends' | 'flies' | 'explodes'
  sits?: number
  look?: HeadLook
}

/** The options of a {@link Head}. */
export interface HeadOptions extends HeadRules {
  robot: Robot
  deck: Deck
}

const TRACK_TURN = 0x10 // the most the head's aim turns toward the droid a pass
const OFFSET = 8 // most heads sit this far across and down from the robot's place
const SIGHT_TURNS = 3 // a flying head looks for the droid one pass in four, by its kind
// The 821's gun: what it sees (an arc either side of where it looks, a range), the droid aimed at from its centre,
// passes aiming, passes firing
const GUN_ARC = 32
const GUN_RANGE = 100
const GUN_AIM_OFFSET = 8
const GUN_AIMING = 5
const GUN_FIRING = 15
// The 729's: passes tracking the droid, and firing back
const TRACKING = 25
// Flying off: shown and looking from a point of its own, at a random heading and speed; it rises to a band, slowing,
// then falls, slowing less, and explodes on landing or on touching anything
const FLIGHT_POINT = 12
const FLIGHT_SPEED = 8192
const FLIGHT_BOX = { left: 0, right: 15, top: 0, bottom: 15 }
const FLYING = 0x800
const FLIGHT_CONTACT_BOX = 32
const LANDING_WATCH = 0x3ff
const FLIGHT_DEPTH = 0x14 // a band further than its robot's
/** A climb: the band moved by, the band to reach, the speed's change a pass. */
interface Climb {
  by: number
  to: number
  slowing: number
}

const RISE: Climb = { by: 2, to: 28, slowing: -1280 }
const FALL: Climb = { by: -2, to: 12, slowing: -768 }
const BURST_SHIFT = 8 // an exploding head's explosion is centred this far up and left
const SPRITE = 4
const SHADOWED = 0x40 // flying, it has a shadow
const FLYING_FRAMES = 0xf // flying, it spins through its sixteen frames
const BAND = 4 // the depth from one band to the next
const LAST_BAND = 0x3c

export class Head extends Thing {
  declare look: HeadLook
  declare robot: Robot
  declare deck: Deck
  declare kind: HeadKind
  declare sweep: [number, number][]
  declare rate: number
  declare engaged: number
  declare place: number
  declare atEnd: 'ends' | 'flies' | 'explodes'
  declare sits: number
  declare heading: number
  declare aim: number
  declare counter: number
  declare speed: number
  declare vx: number
  declare vy: number
  declare screenY: number
  declare leaving: boolean
  declare landing: boolean

  /**
   * @param options
   * @param options.robot
   * @param options.deck
   * @param options.kind 'sweep', 'burst' (ahead, tracking for a while when the robot attacks), 'gun' (the
   *   821's) or 'emplacement' (the 729's)
   * @param options.sweep its aims and how many passes it holds each, in turn
   * @param options.rate how far it turns toward its aim a pass
   * @param options.engaged a burst head's passes tracking (it then turns at twice its rate)
   * @param options.place its kind's number, as the original keeps it, which sets the pass it looks on
   * @param options.atEnd at its robot's end: 'ends', 'flies' (when the robot's head is to fly) or 'explodes'
   * @param options.sits how far across and down from the robot's place it sits
   * @param options.look its picture: { frameBase, add, shift, draw } (its frame from the robot's heading and
   *   its own, turned by `add`, shifted down by `shift`)
   */
  constructor ({ robot, deck, kind = 'sweep', sweep = [], rate, engaged = 0, place = 0, atEnd = 'ends', sits = OFFSET, look = { frameBase: 0, add: 0, shift: 0 } }: HeadOptions) {
    super()
    this.look = look
    this.onDeck = true
    this.draw = look.draw || SPRITE
    this.frameBase = look.frameBase
    this.robot = robot
    this.deck = deck
    this.kind = kind
    this.sweep = sweep
    this.rate = rate
    this.engaged = engaged
    this.place = place
    this.atEnd = atEnd
    this.sits = sits
    this.heading = 0
    this.aim = 0
    this.counter = 0
    this.speed = 0
    this.vx = 0
    this.vy = 0
    this.screenY = 0
    this.leaving = false
    this.landing = false
  }

  /** One turn: its robot ending, what it does at that (its place taken from the robot first). */
  turn (): void {
    if (this.robot.ending && !this.leaving) {
      this.leaving = true
      this.follow()
      this.become(this.robotEnded())
    }
    super.turn()
  }

  * life (): Turns {
    switch (this.kind) {
      case 'burst': return yield * this.burstHead()
      case 'gun': return yield * this.gunHead()
      case 'emplacement': return yield * this.emplacementHead()
      default: return yield * this.sweepingHead()
    }
  }

  // Sweeping its aims; while the robot attacks, tracking the droid instead, and then the sweep from its start
  * sweepingHead (): Turns {
    for (;;) yield * this.sweepOnce()
  }

  // The sweep once through, or until it has tracked the droid
  * sweepOnce (): Turns {
    for (const [aim, passes] of this.sweep) {
      this.aim = aim
      for (let i = 0; i < passes; i++) {
        this.follow()
        if (this.robot.engaged) {
          do {
            this.track()
            this.turret(this.rate)
            yield
            this.follow()
          } while (this.robot.engaged)
          return
        }
        this.turret(this.rate)
        yield
      }
    }
  }

  // Looking straight ahead; when the robot attacks, tracking the droid for a while, then ahead again
  * burstHead (): Turns {
    for (;;) {
      this.aim = 0
      for (;;) {
        this.follow()
        if (this.robot.engaged) break
        this.turret(this.rate)
        yield
      }
      for (let i = 0; i < this.engaged; i++) {
        if (i) this.follow()
        this.track()
        this.turret(this.rate * 2)
        yield
      }
      this.follow()
    }
  }

  // The 821's gun: ahead, looking for the droid (in its sights, or firing while the head shows); then aiming at it
  // and firing, while it stays in its sights
  * gunHead (): Turns {
    for (;;) {
      this.aim = 0
      for (;;) {
        this.follow()
        if (this.sees() || this.hears()) break
        this.turret(this.rate)
        yield
      }
      this.counter = 0
      for (let i = 0; i < GUN_AIMING; i++) {
        this.track(GUN_AIM_OFFSET)
        this.follow()
        this.turret(this.rate)
        yield
      }
      do {
        for (let i = 0; i < GUN_FIRING; i++) {
          this.track(GUN_AIM_OFFSET)
          this.follow()
          this.turret(this.rate)
          if (this.waiting()) this.fire()
          yield
        }
      } while (this.sees())
    }
  }

  // The 729's gun: ahead until the droid shows, then tracking it for a while; the droid firing meanwhile, tracking it
  // and firing back for as long
  * emplacementHead (): Turns {
    for (;;) {
      this.aim = 0
      for (;;) {
        this.follow()
        if (this.deck.droidThere(this)) break
        this.turret(this.rate)
        yield
      }
      let answering = false
      for (let i = 0; i < TRACKING; i++) {
        this.track()
        if (this.hears()) {
          answering = true
          break
        }
        this.follow()
        this.turret(this.rate)
        this.waiting()
        yield
      }
      if (!answering) continue
      for (let i = 0; i < TRACKING; i++) {
        this.track()
        this.follow()
        this.turret(this.rate)
        if (this.waiting()) this.fire()
        yield
      }
    }
  }

  // Its robot ended: by its kind, it ends, flies off (when the robot's head is to) or explodes
  * robotEnded (): Turns {
    switch (this.atEnd) {
      case 'explodes': return yield * this.burst()
      case 'flies':
        if (this.robot.headFlies) return yield * this.fly()
        break
      default:
    }
  }

  // Flying off: rising, slowing, to its top band, then falling to the floor, and the explosion
  * fly (): Turns {
    this.depth = FLIGHT_DEPTH
    this.draw = SHADOWED
    this.hidden = false
    this.deck.sight(this, FLIGHT_POINT)
    this.heading = this.deck.dice.between(0, 255)
    this.speed = FLIGHT_SPEED
    this.steer()
    this.deck.contacts.give(this, FLYING, FLIGHT_CONTACT_BOX)
    for (;;) {
      this.flyOn()
      yield
      this.faster(RISE.slowing)
      if (this.climb(RISE)) break
      this.spin()
    }
    this.deck.contacts.give(this, 0, FLIGHT_CONTACT_BOX)
    this.watching = LANDING_WATCH
    this.landing = true
    for (;;) {
      this.flyOn()
      yield
      this.faster(FALL.slowing)
      if (this.climb(FALL)) break
      this.spin()
    }
    yield * this.burst()
  }

  // Falling, anything touching it sets it off
  touched (): void {
    if (this.landing) {
      this.landing = false
      this.become(this.burst())
    }
  }

  // Flying, the next of its frames
  spin (): void {
    this.frameTurn = (this.frameTurn + 1) & FLYING_FRAMES
  }

  flyOn (): void {
    this.deck.map.move(this, FLIGHT_BOX)
    if ((this.deck.clock.value & SIGHT_TURNS) === ((this.place >> 5) & SIGHT_TURNS)) this.deck.sight(this, FLIGHT_POINT)
    this.toScreen()
  }

  * burst (): Turns {
    this.px = this.px - BURST_SHIFT
    this.py = this.py - BURST_SHIFT
    yield * this.deck.explosion(this)
  }

  // On the robot, a band further
  follow (): void {
    if (this.robot.ended) return
    this.x = this.robot.x + (this.sits << 16)
    this.y = this.robot.y + (this.sits << 16)
    const d = this.robot.depth
    this.depth = Head.signed16(d) <= LAST_BAND - 1 ? d + BAND : d
    this.screenY = this.robot.screenY + this.sits
    this.hidden = this.robot.hidden
  }

  // Its heading turned toward its aim; its frame by where it looks
  turret (rate: number): void {
    this.heading = (this.heading & 0xff00) | (this.deck.geometry.stepToward(this.aim, this.heading, rate) & 0xff)
    this.frameTurn = ((this.robot.heading + this.heading + this.look.add) & 0xff) >>> this.look.shift
  }

  // Where it looks: the robot's heading turned by its own
  get looking (): number {
    const h = this.robot.heading
    return (h & 0xff00) | ((h + this.heading) & 0xff)
  }

  // Its aim turned toward the droid (by up to 16 a pass), the droid aimed at from `offset` across and down
  track (offset = 0): void {
    const droid = this.deck.droidFor(this)
    if (!droid) return
    const dx = Head.signed16(droid.px - this.px - offset)
    const dy = Head.signed16(droid.py - this.py - offset)
    const turn = this.deck.geometry.turnTo(this.looking, TRACK_TURN, dx, dy)
    if (turn & 0xff) this.aim = (turn + this.heading) & 0xff
  }

  // The droid in its sights (the 821's), while it shows
  sees (): boolean {
    return !this.hidden && this.deck.inSights(this, this.looking & 0xff, GUN_ARC, GUN_RANGE)
  }

  // The droid firing, while it shows
  hears (): boolean {
    return this.deck.shotFired && !this.hidden
  }

  // Its counter run down a pass: true once it is out (and it shows)
  waiting (): boolean {
    const n = Head.signed16(this.counter)
    if (n > 0) this.counter = n - 1
    return n === 0 && !this.hidden
  }

  // A shot of the class's turret weapon, where it looks
  fire (): void {
    this.robot.fireFrom(this, this.looking)
  }

  steer (): void {
    const [vx, vy] = this.deck.geometry.velocity(this.speed, this.heading)
    this.vx = vx
    this.vy = vy
  }

  // Its speed changed; below none it stops
  faster (by: number): void {
    const s = (this.speed + by) & 0xffff
    if (s & 0x8000) {
      this.speed = 0
      this.vx = 0
      this.vy = 0
      return
    }
    this.speed = s
    this.steer()
  }

  // Its band moved toward another; true on reaching it
  climb ({ by, to }: Climb): boolean {
    const d = ((this.depth + by) << 16) >> 16
    if (by >= 0 ? d >= to : d <= to) {
      this.depth = to
      return true
    }
    this.depth = d
    return false
  }

  toScreen (): void {
    this.screenY = this.deck.screenY(this.py)
  }

  static signed16 (v: number): number { return (v << 16) >> 16 }
}
