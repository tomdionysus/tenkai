import { Kind } from '../Kind.ts'
import type { Turns } from '../Kind.ts'

/**
 * The lake's flyers (notes/creatures.md, the lake): eleven come in off either side of the screen and chase the hero,
 * flapping along a wave, turning about as they pass him; one is struck down after 300 frames in the air, or by the
 * mace, and comes in again; all go once the camera is far enough east.
 */
export class Flyer extends Kind {
  /** The camera's x from which a flyer coming in goes instead, and at which the flyers go or are struck */
  static readonly NO_MORE = 17464
  static readonly GONE_AT = 17608
  static readonly STRUCK_AT = 17394
  /** Frames in the air before one is struck down */
  static readonly LIFETIME = 300
  /** How far from the camera's x it comes in, on the left and on the right, and how much nearer with the hero on a
   * ladder */
  static readonly IN_LEFT = 216
  static readonly IN_RIGHT = 550
  static readonly NEARER_ON_LADDER = 80
  /** The heights it comes in at, below the camera's y, one chosen by chance */
  static readonly HEIGHTS = [-25, 4, 37, 60, 90, 120, 150, 190]
  /** Where it turns about: flying right, past this far from the camera; flying left, within this */
  static readonly TURN_RIGHTWARDS = 378
  static readonly TURN_LEFTWARDS = 362
  /** The wave it flaps along: each frame of the flight, the lines it drops by, shown three frames each */
  static readonly WAVE: Array<[number, number]> = [[1, 5], [2, 7], [3, 1], [4, -1], [3, 1], [2, -1], [1, -7], [0, -5]]
  static readonly WAVE_FRAMES = 3
  /** Struck down: six frames, four frames apart */
  static readonly STRUCK_FRAMES = 6
  static readonly STRUCK_WAIT = 4

  /** Frames since it came in */
  declare age: number

  * life (): Turns {
    this.comeIn()
  }

  die (): Turns { return this.struck() }

  touched (): Turns { return this.struck() }

  /** Come in ($D656): off the screen's left flying right, or its right flying left, by chance, at a height by chance;
   * with the camera past NO_MORE, gone instead. */
  comeIn (): never {
    this.age = 0
    if (this.camera.x > Flyer.NO_MORE) this.become(this.gone())
    this.c.y = Flyer.HEIGHTS[(this.random() & 14) / 2] + this.camera.y
    const nearer = this.hero.onLadder ? Flyer.NEARER_ON_LADDER : 0
    if (this.random() & 128) {
      this.c.x = this.camera.x + Flyer.IN_LEFT + nearer
      this.become(this.flying('right'))
    }
    this.c.x = this.camera.x + Flyer.IN_RIGHT - nearer
    this.become(this.flying('left'))
  }

  /** Flying one way ($D3E2, $D4BC): along the wave, chasing the hero each frame, until something sends it elsewhere. */
  * flying (way: 'right' | 'left'): Turns {
    this.show('flyer-' + way + '-0')
    for (;;) {
      for (const [frame, drop] of Flyer.WAVE) {
        this.show('flyer-' + way + '-' + frame)
        this.c.y += drop
        this.c.countB = Flyer.WAVE_FRAMES
        do {
          this.chase()
          this.chasing(way)
          yield
        } while (--this.c.countB !== 0)
      }
    }
  }

  /** A frame of the chase ($D596, $D5DE): gone with the camera at GONE_AT or on; struck after its lifetime, or with
   * the camera at STRUCK_AT; turned about as it passes the hero. */
  chasing (way: 'right' | 'left'): void {
    const cx = this.camera.x
    if (cx >= Flyer.STRUCK_AT) this.become(this.gone())
    this.age++
    if (this.age >= Flyer.LIFETIME) this.become(this.struck())
    const d = this.fromCamera
    if (way === 'right' ? d > Flyer.TURN_RIGHTWARDS : d <= Flyer.TURN_LEFTWARDS) this.become(this.flying(way === 'right' ? 'left' : 'right'))
    if (cx === Flyer.STRUCK_AT) this.become(this.struck())
    if (cx === Flyer.GONE_AT) this.become(this.gone())
  }

  /** Struck down ($D626): harmless and unhittable while it falls through its struck frames, then whole again and in
   * once more. */
  * struck (): Turns {
    this.touches(false)
    this.c.damage = 0
    this.c.energy = 0
    this.show('flyer-struck-0')
    this.c.countA = Flyer.STRUCK_FRAMES - 1
    do {
      yield * this.waitB(Flyer.STRUCK_WAIT)
      this.show('flyer-struck-' + (Flyer.STRUCK_FRAMES - this.c.countA))
    } while (--this.c.countA !== 0)
    this.c.mode = 0
    this.c.energy = 3
    this.c.damage = 2
    this.touches(() => this.struck())
    this.comeIn()
  }

  * gone (): Turns {
    this.vanish()
  }
}
