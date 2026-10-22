import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import { Points } from './Points.ts'

/**
 * The bats at the place's east (group 7, five in slots 0 to 4, $B9CC): each comes in at one of four places by chance,
 * from a table for where the camera is, and chases the hero, flapping along a wave, turning about as it passes him;
 * past the edge of its ground it goes up in smoke and comes in again, as it does struck (leaving its points) or
 * touching him; with the camera far enough east none comes in.
 */
export class Bat extends KaramoonKind {
  /** The camera's x from which one coming in is gone instead */
  static readonly NO_MORE = 20394
  /** Where it comes in: one of four places by chance from the table for the camera's x (the first up to NEAR_TO, the
   * second to MID_TO), and the way the table gives it */
  static readonly NEAR_TO = 19994
  static readonly MID_TO = 20190
  static readonly TABLES: Array<{ way: number, places: Array<[number, number]> }> = [
    { way: 0, places: [[20088, 16540], [20256, 16480], [20360, 16608], [20342, 16472]] },
    { way: 1, places: [[20336, 16472], [20432, 16408], [20544, 16408], [20544, 16574]] },
    { way: -1, places: [[20740, 16576], [20740, 16464], [20704, 16736], [20544, 16574]] }
  ]
  /** Flying right, past RIGHT_EDGE for its way it goes up in smoke, and beyond TURN_LEFT from the camera it turns
   * left; flying left, at LEFT_EDGE or before it goes up in smoke, and within TURN_RIGHT it turns right */
  static readonly RIGHT_EDGE: Record<number, number> = { 0: 20326, 1: 20640, [-1]: 20742 }
  static readonly LEFT_EDGE: Record<number, number> = { 0: 20080, 1: 20328, [-1]: 20560 }
  static readonly TURN_LEFT = 378
  static readonly TURN_RIGHT = 362
  /** The flap: each frame of it with the lines it drops by, WAVE_FRAMES frames each, and the rise after the last */
  static readonly WAVE: Array<[number, number]> = [[0, 0], [1, 12], [2, 14], [3, 1], [4, -1], [3, 1], [2, -1], [1, -14]]
  static readonly WAVE_RISE = -12
  static readonly WAVE_FRAMES = 3
  /** Its damage, and the size it is given whole again, before its first frame sets its own */
  static readonly DAMAGE = 4
  static readonly WHOLE_SIZE: [number, number] = [32, 33]

  /** The way it came in by: the table's */
  declare way: number

  constructor (...args: ConstructorParameters<typeof KaramoonKind>) {
    super(...args)
    this.way = 0
  }

  * life (): Turns {
    this.comeIn()
  }

  die (): Turns { return this.dying() }

  touched (): Turns { return this.smoked() }

  /** Come in ($BC2A): gone with the camera at NO_MORE or past; else at one of the four places of the table for the
   * camera's x, by chance, with the table's way, flying right. */
  comeIn (): never {
    const cx = signed(this.camera.x)
    if (cx >= Bat.NO_MORE) this.become(this.gone())
    const table = Bat.TABLES[cx < Bat.NEAR_TO ? 0 : cx <= Bat.MID_TO ? 1 : 2]
    this.way = table.way
    const [x, y] = table.places[this.random() & 3]
    this.c.x = x
    this.c.y = y
    this.become(this.flying('right'))
  }

  /** Flying one way ($B9D0, $BADC): along the wave, chasing the hero each frame and looking where it is. */
  * flying (way: 'right' | 'left'): Turns {
    for (;;) {
      for (const [frame, drop] of Bat.WAVE) {
        this.show('bat-' + way + '-' + frame)
        this.c.y += drop
        this.c.countB = Bat.WAVE_FRAMES
        do {
          this.chase()
          this.look(way)
          yield
        } while (--this.c.countB !== 0)
      }
      this.c.y += Bat.WAVE_RISE
    }
  }

  /** A frame of the flight ($BAA6 flying right, $BBB2 left): up in smoke past the edge of its ground for its way, or
   * turned about as it passes the hero. */
  look (way: 'right' | 'left'): void {
    const x = signed(this.c.x)
    const d = this.fromCamera
    if (way === 'right') {
      if (x > Bat.RIGHT_EDGE[this.way]) this.become(this.smoked())
      if (d > Bat.TURN_LEFT) this.become(this.flying('left'))
    } else {
      if (x <= Bat.LEFT_EDGE[this.way]) this.become(this.smoked())
      if (d <= Bat.TURN_RIGHT) this.become(this.flying('right'))
    }
  }

  /** Struck down ($BBE6): its points left, then up in smoke. */
  * dying (): Turns {
    this.spawn(Points.SLOT, 'points-16')
    yield * this.smoked()
  }

  /** Up in smoke ($BBEC): harmless, unhittable and raw; the smoke's steps on counter B with waits on A; then whole
   * again, and in once more. */
  * smoked (): Turns {
    this.touches(false)
    this.c.damage = 0
    this.c.mode = -1
    this.c.energy = 0
    this.smokeStart()
    yield * this.smoking('countB', 'countA')
    this.c.mode = 0
    this.c.energy = 1
    this.c.damage = Bat.DAMAGE
    this.size(...Bat.WHOLE_SIZE)
    this.touches(() => this.smoked())
    this.comeIn()
  }
}
