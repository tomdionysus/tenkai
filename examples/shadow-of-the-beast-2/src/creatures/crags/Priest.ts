import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The priest of Ishran at the ladder by the gate (group 4, slot 0, $C6D8; his kill flag set from the start, so he
 * comes but once): he walks in, then stands over the ladder shifting from foot to foot and talks (notes/talk.md),
 * throwing a missile now and then by chance when the slot for it is free; after CYCLES of standing he lets the
 * ladder fall (its map gone, the sprite object sent falling, a hero on it falling too, darkened) and walks off, gone
 * for good; and he goes when the camera comes to the gate from either side. Struck down (the gate's object noted
 * come down) his spirit rises.
 */
export class Priest extends CragsKind {
  /** The walk in: WALK_CYCLES cycles, WALK_STEPS steps of STRIDE a frame; off: OFF_CYCLES of OFF_STRIDE, from
   * OFF_DOWN lower */
  static readonly WALK_CYCLES = 4
  static readonly WALK_STEPS = 4
  static readonly STRIDE = 4
  static readonly OFF_CYCLES = 2
  static readonly OFF_STRIDE = 3
  static readonly OFF_DOWN = 20
  /** Standing: from STAND_AT (over and up), each frame STAND_FRAMES frames; CYCLES of it before the ladder falls */
  static readonly STAND_AT: [number, number] = [8, -26]
  static readonly STAND_FRAMES = 8
  static readonly CYCLES = 30
  /** A throw: one chance in THROW_CHANCE + 1 a cycle, into MISSILE_SLOT when free, THROW_HOLD frames */
  static readonly THROW_CHANCE = 7
  static readonly MISSILE_SLOT = 1
  static readonly THROW_HOLD = 20
  /** He goes with the camera at GONE_AT, or at GONE_AT_LOW from GONE_BELOW down */
  static readonly GONE_AT = 14208
  static readonly GONE_AT_LOW = 14010
  static readonly GONE_BELOW = 16672
  /** The ladder: its map column and rows; the sprite object's script as it falls; the hero's colour then */
  static readonly LADDER_COLUMN = 86
  static readonly LADDER_ROWS: [number, number] = [16, 24]
  static readonly LADDER_FALLING = 54138
  static readonly DARKENED = [0, 2, 0]
  /** Struck down: the sprite object come down to OBJECT_DOWN_AT is noted; his spirit from STRUCK_DOWN lower */
  static readonly OBJECT_DOWN_AT = 16632
  static readonly STRUCK_DOWN = 8

  /** The cycles of standing left */
  declare count: number

  constructor (...args: ConstructorParameters<typeof CragsKind>) {
    super(...args)
    this.count = 0
  }

  /** Walking in ($C6D8, $C81A), then standing (his message, an empty one, is not shown by the remake). */
  * life (): Turns {
    this.count = Priest.CYCLES
    this.creatures.mark(this.c)
    yield * this.walking(Priest.WALK_CYCLES, Priest.WALK_STEPS, Priest.STRIDE, 0)
    this.c.mode = 0
    this.show('man-stand-0')
    this.c.x += Priest.STAND_AT[0]
    this.c.y += Priest.STAND_AT[1]
    yield * this.standing()
  }

  die (): Turns { return this.dying() }

  /** A man's walk ($C6DC, $C8B4, $CA04): so many cycles of its frames, each with its steps of a move a frame. */
  * walking (cycles: number, steps: number, dx: number, dy: number): Turns {
    const c = this.c
    c.countB = cycles
    do {
      c.countA = 4
      do {
        yield * this.stepping(steps, dx, dy)
        this.show('man-walk-' + (5 - c.countA))
      } while (--c.countA !== 0)
      this.show('man-walk-2')
      c.countA = 2
      do {
        yield * this.stepping(steps, dx, dy)
        this.show('man-walk-' + (c.countA - 1))
      } while (--c.countA !== 0)
    } while (--c.countB !== 0)
  }

  /** A frame's steps of the walk: so many moves, a frame each. */
  * stepping (steps: number, dx: number, dy: number): Turns {
    for (let n = 0; n < steps; n++) {
      this.c.x += dx
      this.c.y += dy
      yield
    }
  }

  /** Standing ($C750): his two frames, STAND_FRAMES frames each with a look, and a cycle counted. */
  * standing (): Turns {
    for (;;) {
      yield * this.looking()
      this.show('man-stand-1')
      yield * this.looking()
      this.show('man-stand-0')
      this.counting()
    }
  }

  * looking (): Turns {
    this.c.countB = Priest.STAND_FRAMES
    do {
      this.look()
      yield
    } while (--this.c.countB !== 0)
  }

  /** The look ($C88A): with the camera at the gate, gone for good. */
  look (): void {
    const cx = this.camera.x
    if (cx === Priest.GONE_AT || (cx === Priest.GONE_AT_LOW && signed(this.camera.y) >= Priest.GONE_BELOW)) this.become(this.dead())
  }

  /** A cycle counted ($C828): before the last, a throw by chance with the missile's slot free; at the last the
   * ladder falls, a hero on it with it, and he walks off. */
  counting (): void {
    if (--this.count !== 0) {
      if (!this.slot(Priest.MISSILE_SLOT).used && (this.random() & Priest.THROW_CHANCE) === 0) this.become(this.throwing())
      return
    }
    for (let row = Priest.LADDER_ROWS[0]; row < Priest.LADDER_ROWS[1]; row++) this.world.setTile(Priest.LADDER_COLUMN, row, 0)
    this.world.thing.script = Priest.LADDER_FALLING
    this.world.flags.ladderGone = 1
    if (this.hero.onLadder) {
      this.hero.falling = true
      this.hero.fallSteps = 0
      this.hero.fallCount = 0
      this.hero.onLadder = false
      this.hero.turning = 0
      this.world.heroColour(Priest.DARKENED)
    }
    this.become(this.leaving())
  }

  /** A throw ($C77C): the missile into its slot, then standing again. */
  * throwing (): Turns {
    this.show('man-throw')
    this.spawn(Priest.MISSILE_SLOT, 'missile')
    yield * this.waitB(Priest.THROW_HOLD)
    this.show('man-stand-0')
    yield * this.standing()
  }

  /** Walking off ($C8A8), gone for good. */
  * leaving (): Turns {
    this.show('man-walk-0')
    this.c.y += Priest.OFF_DOWN
    yield * this.walking(Priest.OFF_CYCLES, Priest.WALK_STEPS, Priest.OFF_STRIDE, 0)
    this.kill()
  }

  /** Struck down ($C904, $C94A): the gate's object noted come down, and his spirit rising. */
  * dying (): Turns {
    if (this.world.thing.y === Priest.OBJECT_DOWN_AT) this.world.flags.objectDown = 1
    this.c.y += Priest.STRUCK_DOWN
    yield * this.passing()
    this.kill()
  }
}
