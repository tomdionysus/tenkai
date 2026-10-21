// A shot: fired by a robot or the droid from its class's muzzle, flying by its weapon's rules. It is a shot of its
// side to what it touches (its weight what it does), and bursts when it hits something it watches for or a wall that
// stops flying things; it ends off the deck or far off the screen. The weapons:
//   shot     the 001's: fast, four steps a pass, a spark a step
//   flame    476's and 783's: a short, slow burst of fire, eight steps a pass, a spark a step, eight passes
//   smart    683's: pushed on from the robot's own speed; stuck in a wall until its picture has played
//   bolt     614's (and 729's turret's): pushed on, its picture flickering
//   beam     742's: a straight line of segments in one of eight ways
//   spark    821's turret's: pushed on, three small particles a pass
//   mine     734's: rises from the floor, then waits to be set off (or blows up anyway)
//   spread   the raiders': three shots fanned out
//   flash    852's: no shot at all, a blast for everything of the other side, the screen flashing
//   ghost    999's: held beside the robot for five frames, then fast, a sparkle a step
// Most show only their sparks; the smart shot, the bolts, the spark, the mine and the ghost have pictures of their own
// (a bolt's first frame turned its way, then a point of colour).

import { Thing } from './Thing.ts'
import { Trail } from './Trail.ts'
import { Particle } from './Particle.ts'
import { BeamSegment } from './BeamSegment.ts'
import { SpreadShot } from './SpreadShot.ts'
import type { Deck } from './Deck.ts'
import type { Droid } from './Droid.ts'
import type { Robot } from './Robot.ts'
import type { Head } from './Head.ts'
import type { FormBody } from './FormBody.ts'
import type { Turns } from './types.ts'

/** A weapon's name. */
export type WeaponName = 'shot' | 'flame' | 'smart' | 'bolt' | 'beam' | 'spark' | 'mine' | 'spread' | 'flash' | 'turretBolt' | 'ghost'

/** What fires a shot. */
export type Shooter = Droid | Robot | Head | FormBody

/** A shot's picture, and its animations by name. */
interface ShotLook {
  draw?: number
  depth?: number
  frameBase?: number
  animation?: string
  flicker?: string
  flickerBase?: number
  arming?: string
  armed?: string
}

/** The options of a {@link Shot}. */
export interface ShotOptions {
  weapon: number
  direction: number
  shooter: Shooter
  robots: boolean
  deck: Deck
  x: number
  y: number
  vx: number
  vy: number
  heading: number
  aim: number
}

const ROBOTS_SHOT = 0x100
const DROIDS_SHOT = 0x200
const WATCHED = 0x3ff // bodies and shots: what a shot bursts on
const AIM_TURN = 16
// The shared blast bit each side sets (everyone of the other side feels it)
const ROBOTS_BLAST = 0x8000
const DROIDS_BLAST = 0x2000
const MINE_TOP = 12 // the depth a mine rises to
const MINE_KIND = 0x800
// The beam's step a pass in each of its eight ways
const BEAM: [number, number][] = [[14, 0], [10, 10], [0, 14], [-10, 10], [-14, 0], [-10, -10], [0, -14], [10, -10]]

// The weapons by their place in the shot table
const WEAPONS: Record<number, WeaponName> = { 0: 'shot', 32: 'flame', 64: 'smart', 96: 'bolt', 128: 'beam', 160: 'spark', 192: 'mine', 224: 'spread', 256: 'flash', 288: 'turretBolt', 320: 'ghost' }
// Their pictures (by name for the animations): a sprite or a point of colour, a depth, a frame base
const SPRITE = 4
const POINT = 0x14
const SHADOWED = 0x40
const LOOKS: Partial<Record<WeaponName, ShotLook>> = {
  smart: { draw: SPRITE, depth: 0x14, frameBase: 0x52, animation: 'smartShot' },
  bolt: { draw: SPRITE, depth: 0x10, frameBase: 0x11c, flicker: 'boltFlicker' },
  turretBolt: { draw: SPRITE, depth: 0x10, frameBase: 0x11c, flicker: 'turretBoltFlicker', flickerBase: 0x4f },
  spark: { draw: SPRITE, depth: 0x14, frameBase: 0x11c },
  mine: { draw: SHADOWED, depth: 0x13, frameBase: 0x76, arming: 'mineArming', armed: 'mineArmed' },
  ghost: { draw: SPRITE, depth: 0x14, frameBase: 0x18f, animation: 'ghostShot' }
}
const TURN_ADD = 16 // a bolt's first frame: its heading, of eight
const TURN_SHIFT = 5
// Sounds: a burst, the ghost let go, the flash's charge and its blast
const BURST_SOUND = 67
const GHOST_SOUND = 83
const FLASH_SOUND = 95
const FLASHED_SOUND = 32
// The flash's glare: the deck's palette from white back to itself over its eight passes
const GLARE = [0, 40, 80, 120, 160, 200, 224, 255]
const WHITE = 0xfff

export class Shot extends Thing {
  declare weapon: WeaponName
  declare direction: number
  declare shooter: Shooter
  declare robots: boolean
  declare deck: Deck
  declare vx: number
  declare vy: number
  declare heading: number
  declare aim: number
  declare speed: number
  declare screenX: number
  declare screenY: number
  declare age: number
  declare look: ShotLook
  declare shifted?: boolean

  /**
   * @param options
   * @param options.weapon the weapon's place in the shot table
   * @param options.direction which of eight ways it goes
   * @param options.shooter what fired it (its parent)
   * @param options.robots whether it is the robots' (else the droid's)
   * @param options.deck
   * @param options.x where it starts (16.16)
   * @param options.y
   * @param options.vx the velocity it starts with (the mover's)
   * @param options.vy
   * @param options.heading
   * @param options.aim
   */
  constructor ({ weapon, direction, shooter, robots, deck, x, y, vx, vy, heading, aim }: ShotOptions) {
    super({ x, y })
    this.weapon = WEAPONS[weapon]
    this.direction = direction
    this.shooter = shooter
    this.robots = robots
    this.kept = shooter.kept
    this.deck = deck
    this.vx = vx | 0
    this.vy = vy | 0
    this.heading = heading & 0xffff
    this.aim = aim & 0xffff
    this.speed = 0
    this.screenX = 0 // where it was last put on the screen (until then, nowhere)
    this.screenY = 0
    this.age = 0
    this.onDeck = true
    const look = LOOKS[this.weapon] || {}
    this.look = look
    this.draw = look.draw || 0
    this.depth = look.depth || 0
    this.frameBase = look.frameBase || 0
    if (look.animation) this.animate(look.animation)
  }

  // Its first frame turned the way it goes (of eight)
  turnFrame (): void {
    this.frameTurn = ((this.heading & 0xff00) | ((this.heading + TURN_ADD) & 0xff)) >>> TURN_SHIFT
  }

  static get WEAPONS (): Record<number, WeaponName> { return WEAPONS }

  // Its side's shot bit with a weight (in the bits above the shots' own)
  side (kind: number): number { return kind | (this.robots ? ROBOTS_SHOT : DROIDS_SHOT) }

  * life (): Turns {
    switch (this.weapon) {
      case 'shot': return yield * this.shot()
      case 'flame': return yield * this.flame()
      case 'smart': return yield * this.smart()
      case 'bolt': return yield * this.bolt()
      case 'turretBolt': return yield * this.turretBolt()
      case 'beam': return yield * this.beam()
      case 'spark': return yield * this.sparking()
      case 'mine': return yield * this.mine()
      case 'spread': return yield * this.spread()
      case 'flash': return yield * this.flash()
      case 'ghost': return yield * this.ghost()
      default: throw new Error('no weapon ' + this.weapon)
    }
  }

  // Touched by a body or a shot (what it watches for): it bursts (a smart shot just ends)
  touched (): void {
    this.watching = 0
    if (this.weapon === 'smart') this.become(this.gone())
    else if (this.weapon === 'mine') this.become(this.minesOff())
    else this.become(this.burst(this.shifted))
  }

  * gone (): Turns {}

  * shot (): Turns {
    this.deck.contacts.give(this, this.side(0x20), 24)
    this.watching = WATCHED
    this.turnToAim()
    this.setSpeed(2048)
    for (;;) {
      for (let i = 0; i < 4; i++) {
        const way = this.clear(8, 8, 8, 8)
        if (way === 'off') return
        if (way === 'walled') return yield * this.burst()
        this.deck.things.addAfter(this, new Trail({ kind: 'shot', from: this, deck: this.deck }))
        this.move()
      }
      this.toScreen()
      yield
      if (this.offScreen(-64, 264)) return
    }
  }

  * flame (): Turns {
    this.deck.contacts.give(this, this.side(0x80), 24)
    this.watching = WATCHED
    this.turnToAim()
    this.setSpeed(1536)
    let way: 'off' | 'walled' | null = this.clear(8, 8, 8, 8)
    for (let i = 0; i < 8; i++) {
      if (way === 'off') return
      if (way === 'walled') return yield * this.burst()
      for (let k = 0; k < 8; k++) {
        this.move()
        this.deck.things.addAfter(this, new Trail({ kind: 'flame', from: this, deck: this.deck }))
      }
      way = this.clear(8, 8, 8, 8)
      if (way === 'off') return
      if (way === 'walled') return yield * this.burst()
      this.toScreen()
      yield
      way = null
    }
  }

  * smart (): Turns {
    // Its picture's eight frames, then gone
    const passes = 9
    this.deck.contacts.give(this, this.side(0x40), 24)
    this.watching = WATCHED
    this.push(8192)
    let stuck = false
    for (this.age = 0; this.age < passes; this.age++) {
      if (!stuck) {
        const way = this.clear(0, 15, 0, 15)
        if (way === 'walled') stuck = true
      }
      this.toScreen()
      yield
      if (!stuck) this.move()
    }
  }

  * bolt (): Turns {
    this.turnFrame()
    this.toScreen()
    yield
    this.draw = POINT
    this.animate(this.look.flicker!)
    this.px = this.px + 8
    this.py = this.py + 8
    this.shifted = true
    this.deck.contacts.give(this, this.side(0x60), 0)
    this.watching = WATCHED
    this.turnToAim()
    this.push(12288)
    for (;;) {
      const way = this.clear(0, 0, 0, 0)
      if (way === 'off') return
      if (way === 'walled') return yield * this.burst(true)
      this.toScreen()
      yield
      if (this.offScreen(-64, 264)) return
      this.move()
    }
  }

  * turretBolt (): Turns {
    this.turnFrame()
    this.toScreen()
    yield
    this.animate(this.look.flicker!, this.look.flickerBase)
    this.deck.contacts.give(this, this.side(0x60), 16)
    this.watching = WATCHED
    this.turnToAim()
    this.push(8192)
    for (;;) {
      const way = this.clear(5, 10, 5, 10)
      if (way === 'off') return
      if (way === 'walled') return yield * this.burst()
      this.toScreen()
      yield
      if (this.offScreen(-32, 232)) return
      this.move()
    }
  }

  * beam (): Turns {
    const [bx, by] = BEAM[this.direction]
    this.vx = bx << 16
    this.vy = by << 16
    let way = this.clear(4, 11, 4, 11)
    if (way === 'off') return
    if (way === 'walled') return yield * this.burst()
    yield
    this.deck.contacts.give(this, this.side(0xa0), 32)
    this.watching = WATCHED
    for (;;) {
      this.deck.things.addAfter(this, new BeamSegment({ x: this.x, y: this.y, direction: this.direction }))
      this.move()
      way = this.clear(4, 11, 4, 11)
      if (way === 'off') return
      if (way === 'walled') return yield * this.burst()
      yield
    }
  }

  * sparking (): Turns {
    this.turnFrame()
    this.toScreen()
    yield
    this.draw = 0
    this.turnToAim()
    this.push(12288)
    let way = this.clear(8, 8, 8, 8)
    if (way === 'off') return
    if (way === 'walled') return yield * this.burst()
    this.move()
    this.deck.contacts.give(this, this.side(0xc0), 24)
    this.watching = WATCHED
    for (;;) {
      way = this.clear(8, 8, 8, 8)
      if (way === 'off') return
      if (way === 'walled') return yield * this.burst()
      for (let i = 0; i < 3; i++) this.deck.things.addAfter(this, new Particle({ kind: 'small', from: this, deck: this.deck }))
      this.toScreen()
      yield
      if (this.offScreen(-64, 264)) return
      this.move()
    }
  }

  * mine (): Turns {
    this.depth = 19
    this.deck.contacts.give(this, MINE_KIND, 24)
    for (;;) {
      this.toScreen()
      yield
      this.depth -= 1
      if (this.depth <= MINE_TOP) {
        this.depth = MINE_TOP
        break
      }
    }
    // Armed: set off by anything touching it, or blowing up after its two waits anyway (flashing, then faster)
    for (let i = 0; i < 4; i++) {
      this.toScreen()
      yield
    }
    this.deck.contacts.give(this, this.side(0), 24)
    this.watching = WATCHED
    this.animate(this.look.arming!)
    for (let i = 0; i < 34; i++) {
      if (i === 17) this.animate(this.look.armed!)
      this.toScreen()
      yield
    }
    yield * this.minesOff()
  }

  * minesOff (): Turns {
    this.watching = 0
    this.px = this.px - 8
    this.py = this.py - 8
    yield * this.deck.explosion(this)
  }

  * spread (): Turns {
    this.turnToAim()
    const count = 3
    const step = 12
    let heading = (this.heading - ((step * (count - 1)) >>> 1)) & 0xffff
    for (let i = 0; i < count; i++) {
      this.deck.things.addAfter(this, new SpreadShot({ heading, parent: this, deck: this.deck, robots: this.robots }))
      heading = (heading & 0xff00) | ((heading + step) & 0xff)
    }
  }

  * flash (): Turns {
    this.deck.soundOn(FLASH_SOUND, 2)
    yield * this.wait(10)
    this.deck.soundOn(FLASHED_SOUND, 2)
    const bit = this.robots ? ROBOTS_BLAST : DROIDS_BLAST
    this.deck.contacts.shared |= bit
    for (const level of GLARE) {
      this.deck.palette(null, level, WHITE)
      yield
    }
    this.deck.contacts.shared &= ~bit
  }

  * ghost (): Turns {
    this.speed = 0x3c00
    // Beside the robot while its five frames play, then off
    for (let i = 0; i < 6; i++) {
      this.beside(true)
      this.toScreen()
      yield
    }
    this.beside(false)
    this.beside(true)
    this.deck.sound(this, GHOST_SOUND)
    this.draw = 0
    this.setSpeed(2048)
    let way = this.clear(8, 8, 8, 8)
    if (way === 'off') return
    if (way === 'walled') return yield * this.burst()
    this.deck.contacts.give(this, this.side(0xe0), 128)
    this.watching = WATCHED
    for (;;) {
      for (let half = 0; half < 2; half++) {
        for (let i = 0; i < 4; i++) {
          this.deck.things.addAfter(this, new Trail({ kind: 'ghost', from: this, deck: this.deck }))
          this.move()
        }
        way = this.clear(8, 8, 8, 8)
        if (way === 'off') return
        if (way === 'walled') return yield * this.burst()
      }
      this.toScreen()
      yield
      if (this.offScreen(-64, 264)) return
    }
  }

  // A burst where it hit: nine small particles over three passes, then gone
  * burst (shifted = false): Turns {
    this.holdAnimation()
    this.draw = 0
    if (shifted) {
      this.px = this.px - 8
      this.py = this.py - 8
      this.screenX = this.screenX - 8
    }
    this.deck.sound(this, BURST_SOUND)
    this.watching = 0
    this.hidden = false
    this.deck.contacts.give(this, 0, 8)
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 3; k++) this.deck.things.addAfter(this, new Particle({ kind: 'small', from: this, deck: this.deck }))
      this.toScreen()
      yield
    }
  }

  // Placed beside its shooter: along its facing (snapped to one of eight ways, or as it is), by its own speed
  beside (snapped: boolean): void {
    // The ghost is fired by its robot itself
    const p = this.shooter as Robot | Droid
    if (!p || p.ended) return
    const keep = this.heading
    this.heading = snapped ? (p.facing + 0x10) & 0xe0 : p.facing
    const [vx, vy] = this.deck.geometry.velocity(this.speed, this.heading)
    this.vx = vx
    this.vy = vy
    this.x = (p.x + vx) | 0
    this.y = (p.y + vy) | 0
    if (snapped) this.heading = keep
  }

  turnToAim (): void {
    this.heading = (this.heading & 0xff00) | (this.deck.geometry.stepToward(this.aim, this.heading, AIM_TURN) & 0xff)
  }

  setSpeed (s: number): void {
    this.speed = s & 0xffff
    const [vx, vy] = this.deck.geometry.velocity(this.speed, this.heading)
    this.vx = vx
    this.vy = vy
  }

  // The speed set, its velocity added to what it had
  push (s: number): void {
    this.speed = s & 0xffff
    const [vx, vy] = this.deck.geometry.velocity(this.speed, this.heading)
    this.vx = (this.vx + vx) | 0
    this.vy = (this.vy + vy) | 0
  }

  move (): void {
    this.x = (this.x + this.vx) | 0
    this.y = (this.y + this.vy) | 0
  }

  clear (left: number, right: number, top: number, bottom: number): 'off' | 'walled' | null {
    return this.deck.map.clear(this, { left, right, top, bottom })
  }

  toScreen (): void {
    this.screenX = this.px
    this.screenY = Shot.signed16(this.deck.screenY(this.py))
  }

  // Off the screen beyond these lines
  offScreen (top: number, bottom: number): boolean {
    return this.screenY < top || this.screenY > bottom
  }

  static signed16 (v: number): number { return (v << 16) >> 16 }
}
