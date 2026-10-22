import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/**
 * The plains' throwers (group 2, slots 1 and 3, $C160): hurt only by the fist (their watchers see to it). Each
 * frame one of them considers: mostly, with the hero far enough off or itself past WALK_UP_TO, it throws a missile
 * when the hero is within reach, or walks left when it is past LEFT_FROM; else it walks right. Thrown back by the
 * fist it slides right and rights itself. Struck down it goes up in smoke, three puffs beside it, and is gone.
 */
export class Thrower extends PlainsKind {
  /** The chance (in 16) of a frame walking right, when the hero is nearer than FAR; up to WALK_UP_TO */
  static readonly FAR = 406
  static readonly WALK_UP_TO = 13088
  /** The hero within reach of a throw: this far from the camera, the distance's low byte at most THROW_BYTE */
  static readonly THROW_WITHIN = 550
  static readonly THROW_BYTE = 7
  /** Its x past which it walks left */
  static readonly LEFT_FROM = 12576
  /** A walk: four frames, each STEPS steps of STRIDE */
  static readonly WALK = ['thrower-walk-1', 'thrower-walk-2', 'thrower-walk-1', 'thrower-walk-0']
  static readonly STEPS = 6
  static readonly STRIDE = 2
  /** The throw: a step forward, a pause, the missile with a lurch, a pause, back */
  static readonly THROW_STEP = 4
  static readonly THROW_PAUSE = 14
  static readonly THROW_LURCH: [number, number] = [-20, 7]
  static readonly THROW_SOUND = 6
  static readonly THROW_HOLD = 20
  static readonly THROW_BACK: [number, number] = [16, -7]
  /** Thrown back: its sound, and how it slides right: SLIDE_FIRST frames of SLIDE_STRIDE, two single strides, then
   * so many frames at each lesser stride, and a hop as it rights itself */
  static readonly THROWN_SOUND = 15
  static readonly SLIDE_FIRST = 6
  static readonly SLIDE_STRIDE = 6
  static readonly SLIDE_SINGLE = [5, 4]
  static readonly SLIDE_REST: Array<[number, number]> = [[2, 3], [3, 2], [4, 1]]
  static readonly RIGHTED: [number, number] = [5, -5]
  /** Dying: the three puffs' slots, and where its own smoke rises */
  static readonly PUFF_SLOTS = [4, 5, 6]
  static readonly SMOKE_AT: [number, number] = [38, 4]

  die (): Turns { return this.dying() }

  * life (): Turns {
    for (;;) {
      this.consider()
      yield
    }
  }

  /** A frame's consideration ($C16A). */
  consider (): void {
    const chance = this.random() & 15
    const d = this.fromCamera
    if (!(chance !== 0 && d >= Thrower.FAR) && signed(this.c.x) < Thrower.WALK_UP_TO) this.become(this.walking('right'))
    if (this.world.thing.out) return
    if (d <= Thrower.THROW_WITHIN && lowByte(d) <= Thrower.THROW_BYTE) this.become(this.throwing())
    if (signed(this.c.x) > Thrower.LEFT_FROM) this.become(this.walking('left'))
  }

  /** A walk one way ($C1B6 left, $C20A right). */
  * walking (way: 'right' | 'left'): Turns {
    const dx = way === 'right' ? Thrower.STRIDE : -Thrower.STRIDE
    for (const frame of Thrower.WALK) {
      this.show(frame)
      this.c.countB = Thrower.STEPS
      do {
        this.c.x += dx
        yield
      } while (--this.c.countB !== 0)
    }
    this.become(this.life())
  }

  /** A throw ($C25E): the missile started from its hand. */
  * throwing (): Turns {
    this.show('thrower-throw-0')
    this.c.x += Thrower.THROW_STEP
    yield * this.waitB(Thrower.THROW_PAUSE)
    this.show('thrower-throw-1')
    this.c.x += Thrower.THROW_LURCH[0]
    this.c.y += Thrower.THROW_LURCH[1]
    this.world.sound(Thrower.THROW_SOUND)
    this.world.startThing('missile', this.c.x, this.c.y)
    yield * this.waitB(Thrower.THROW_HOLD)
    this.show('thrower-walk-0')
    this.c.x += Thrower.THROW_BACK[0]
    this.c.y += Thrower.THROW_BACK[1]
    this.become(this.life())
  }

  /** Thrown back by the fist ($C302): unhittable, sliding right, then on its feet again. */
  * thrownBack (): Turns {
    this.world.sound(Thrower.THROWN_SOUND)
    this.c.mode = 1
    this.show('thrower-thrown')
    this.c.countB = Thrower.SLIDE_FIRST
    do {
      this.c.x += Thrower.SLIDE_STRIDE
      yield
    } while (--this.c.countB !== 0)
    for (const stride of Thrower.SLIDE_SINGLE) {
      this.c.x += stride
      yield
    }
    for (const [frames, stride] of Thrower.SLIDE_REST) {
      this.c.countB = frames
      do {
        this.c.x += stride
        yield
      } while (--this.c.countB !== 0)
    }
    this.show('thrower-walk-0')
    this.c.x += Thrower.RIGHTED[0]
    this.c.y += Thrower.RIGHTED[1]
    this.c.mode = 0
    this.become(this.life())
  }

  /** Struck down ($C36E): three puffs spawned beside it, its own smoke, gone. */
  * dying (): Turns {
    Thrower.PUFF_SLOTS.forEach((slot, n) => this.spawn(slot, 'thrower-puff-' + n))
    this.c.x += Thrower.SMOKE_AT[0]
    this.c.y += Thrower.SMOKE_AT[1]
    this.c.mode = -1
    this.smoke(0)
    this.size(PlainsKind.SMOKE_SIZE, PlainsKind.SMOKE_SIZE)
    yield * this.burst()
    this.vanish()
  }
}

/** A number's low byte as a signed number. */
const lowByte = (v: number): number => (v << 24) >> 24
