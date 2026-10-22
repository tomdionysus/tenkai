import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/** The way a flapper flies. */
export type Way = 'right' | 'left'

/**
 * The flappers of the crags' way (group 3, slots 3 to 6; $C406 one that rises at once, $C3F2 one that walks right
 * first, $C4F8 two that rise facing left): each rises from the ground through three frames and flies, flapping,
 * chasing the hero; flying right it turns about past FAR_RIGHT from the camera, flying left within NEAR_LEFT; at the
 * way's ends it stops. Touching the hero, stopped or struck down (with points left), it goes up in smoke and comes
 * in again at one of eight heights by chance, from the west walking right or from the east walking left, and rises
 * again. With the gate's guards out they are gone.
 */
export class Flapper extends CragsKind {
  /** Coming in ($C62E): the heights, the first four from IN_RIGHT walking right, the rest from IN_LEFT walking left */
  static readonly HEIGHTS = [16425, 16489, 16553, 16553, 16457, 16521, 16582, 16646]
  static readonly IN_RIGHT = 14420
  static readonly IN_LEFT = 14636
  static readonly WALK = 40
  /** Rising: three frames RISE_WAIT frames apart, up RISE_UP after the second and RISE_MORE after the third */
  static readonly RISE_WAIT = 3
  static readonly RISE_UP = 15
  static readonly RISE_MORE = 16
  /** Into the flight: a step of FLIGHT_IN back, then the flapping, each frame with its lift and FLAP frames of the
   * chase */
  static readonly FLIGHT_IN = 16
  static readonly FLAP = 4
  static readonly FLAPPING: Array<[number, number]> = [[0, 0], [1, 0], [2, 6], [3, -1], [2, 1], [1, -6]]
  /** Flying right, it stops at STOP_RIGHT and turns past FAR_RIGHT from the camera; flying left, it stops at
   * STOP_LEFT and turns within NEAR_LEFT */
  static readonly STOP_RIGHT = 14586
  static readonly FAR_RIGHT = 378
  static readonly STOP_LEFT = 14444
  static readonly NEAR_LEFT = 362
  /** Struck ($C66C): shifted by STRUCK_OVER when showing one of the rightward frames (and its left standing one) */
  static readonly STRUCK_OVER: [number, number] = [8, 3]
  static readonly RIGHTWARD = ['flapper-right', 'flapper-fly-right-0', 'flapper-fly-right-1', 'flapper-fly-right-2', 'flapper-fly-right-3', 'flapper-left']
  static readonly POINTS_SLOT = 11
  /** Whole again: its energy, damage and size */
  static readonly ENERGY = 1
  static readonly DAMAGE = 4
  static readonly SIZE: [number, number] = [32, 33]

  /** Rising at once ($C406). */
  life (): Turns { return this.rising('right') }

  die (): Turns { return this.struckDown() }

  touched (): Turns { return this.stopped() }

  /** With the gate's guards out, gone ($C688). */
  unlessOut (): void {
    if (this.world.flags.guardsOut) this.become(this.gone())
  }

  /** Rising from the ground ($C406, $C4F8), then into the flight its way. */
  * rising (way: Way): Turns {
    this.unlessOut()
    this.show('flapper-rise-' + way + '-0')
    yield * this.waitB(Flapper.RISE_WAIT)
    this.show('flapper-rise-' + way + '-1')
    yield * this.waitB(Flapper.RISE_WAIT)
    this.c.y -= Flapper.RISE_UP
    this.show('flapper-rise-' + way + '-2')
    yield * this.waitB(Flapper.RISE_WAIT)
    if (way === 'left') this.c.x -= Flapper.FLIGHT_IN
    this.c.y -= Flapper.RISE_MORE
    yield * this.flying(way)
  }

  /** Flying its way ($C430 right, $C522 left): a step in, then the flapping with a chase and a look each frame. */
  * flying (way: Way): Turns {
    this.c.x += way === 'right' ? -Flapper.FLIGHT_IN : Flapper.FLIGHT_IN
    for (;;) {
      for (const [frame, lift] of Flapper.FLAPPING) {
        this.show('flapper-fly-' + way + '-' + frame)
        this.c.y += lift
        this.c.countB = Flapper.FLAP
        do {
          this.chase()
          this.look(way)
          yield
        } while (--this.c.countB !== 0)
      }
    }
  }

  /** The look ($C4CC flying right, $C5BE flying left): at the way's end it stops; far enough from the camera
   * flying right, or near enough flying left, it turns about (that first). */
  look (way: Way): void {
    const x = signed(this.c.x)
    const d = this.fromCamera
    let to: Turns | null = null
    if (way === 'right') {
      if (x >= Flapper.STOP_RIGHT) to = this.stopped()
      if (d > Flapper.FAR_RIGHT) to = this.flying('left')
    } else {
      if (x <= Flapper.STOP_LEFT) to = this.stopped()
      if (d <= Flapper.NEAR_LEFT) to = this.flying('right')
    }
    if (to) this.become(to)
  }

  /** Struck ($C66C): over and down a little, when showing a rightward frame. */
  struck (): void {
    if (Flapper.RIGHTWARD.some((f) => this.shows(f))) this.c.x += Flapper.STRUCK_OVER[0]
    this.c.y += Flapper.STRUCK_OVER[1]
  }

  /** Stopped, or touching the hero ($C5DA): up in smoke and in again. */
  * stopped (): Turns {
    this.struck()
    yield * this.fading()
  }

  /** Struck down ($C5E2): its points left, up in smoke and in again. */
  * struckDown (): Turns {
    this.struck()
    this.spawn(Flapper.POINTS_SLOT, 'points-16')
    yield * this.fading()
  }

  /** Up in smoke ($C5EC): harmless and unhittable through it, then whole again, and in once more. */
  * fading (): Turns {
    this.touches(false)
    this.c.damage = 0
    this.c.mode = -1
    this.c.energy = 0
    yield * this.smoking('smoke', 'countB', 'countA')
    this.c.mode = 0
    this.c.energy = Flapper.ENERGY
    this.c.damage = Flapper.DAMAGE
    this.size(...Flapper.SIZE)
    this.touches(() => this.stopped())
    this.c.damage = Flapper.DAMAGE
    this.comeIn()
  }

  /** Coming in ($C62E): at one of the heights by chance, the first four from the west walking right, the rest from
   * the east walking left. */
  comeIn (): never {
    const n = this.random() & (Flapper.HEIGHTS.length - 1)
    this.c.y = Flapper.HEIGHTS[n]
    if (n < Flapper.HEIGHTS.length / 2) {
      this.c.x = Flapper.IN_RIGHT
      this.show('flapper-right')
      this.become(this.walking('right'))
    }
    this.c.x = Flapper.IN_LEFT
    this.show('flapper-left')
    this.become(this.walking('left'))
  }

  /** Walking in ($C3F2 right, $C4E8 left): WALK steps, then rising. */
  * walking (way: Way): Turns {
    if (way === 'right') this.unlessOut()
    this.c.countB = Flapper.WALK
    do {
      this.c.x += way === 'right' ? 1 : -1
      yield
    } while (--this.c.countB !== 0)
    yield * this.rising(way)
  }
}

/** The flapper that walks right first ($C3F2). */
export class WalkingFlapper extends Flapper {
  life (): Turns { return this.walking('right') }
}

/** The flappers that rise facing left ($C4F8). */
export class LeftFlapper extends Flapper {
  life (): Turns { return this.rising('left') }
}
