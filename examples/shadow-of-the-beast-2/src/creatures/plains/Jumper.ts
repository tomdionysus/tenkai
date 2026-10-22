import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/**
 * The plains' jumpers (notes/creatures.md; group 3, seven of them, $BE9E): each waits a while by chance, then comes
 * in at one of eight places along from the camera, jumping right from the four nearer ones or left from the four
 * farther, three leaps at a time with a pause before each; off the screen it comes in again; past the camera's
 * NO_MORE it goes up in smoke and comes in again whole, as it does struck or touching the hero; past GONE_AT it goes.
 */
export class Jumper extends PlainsKind {
  /** The camera's x past which one coming in goes instead, and from which one jumping goes up in smoke */
  static readonly NO_MORE = 14012
  /** The places along from the camera it comes in at (the first four jumping right), and the height */
  static readonly PLACES = [216, 184, 152, 168, 550, 582, 614, 598]
  static readonly RIGHTWARD = 4
  static readonly HEIGHT = 16580
  /** Off the screen (from the camera, less than or more than these) it comes in again */
  static readonly SCREEN_LEFT = 216
  static readonly SCREEN_RIGHT = 550
  /** The longest wait before it first comes in, by chance */
  static readonly LONGEST_WAIT = 128
  /** Leaps in a row, the pause before each, and how far each frame carries it */
  static readonly LEAPS = 3
  static readonly PAUSE = 30
  static readonly STRIDE = 2
  /** The leap's arc after its first two frames (which rise 5 and 7): how many frames at each rise, then the two
   * frames of landing (dropping 7 and 5) */
  static readonly ARC: Array<[number, number]> = [[4, -4], [3, -3], [4, -2], [5, -1], [5, 0], [5, 1], [4, 2], [3, 3], [4, 4]]
  static readonly RISE_FIRST = -5
  static readonly RISE_SECOND = -7
  /** Its size whole, and what it has then */
  static readonly WIDTH = 32
  static readonly HEIGHT_WHOLE = 22
  static readonly ENERGY = 3
  static readonly DAMAGE = 2

  die (): Turns { return this.struck() }

  touched (): Turns { return this.struck() }

  * life (): Turns {
    this.c.countB = (this.random() & (Jumper.LONGEST_WAIT - 1)) + 1
    yield * this.waitB(1)
    this.comeIn()
  }

  /** Come in ($C0B6): past NO_MORE gone instead; else at one of the eight places from the camera, by chance, jumping
   * right from the first four, left from the others. */
  comeIn (): never {
    if (this.camera.x > Jumper.NO_MORE) this.become(this.gone())
    const n = (this.random() & 14) / 2
    this.c.x = Jumper.PLACES[n] + this.camera.x
    this.c.y = Jumper.HEIGHT
    const way = n < Jumper.RIGHTWARD ? 'right' : 'left'
    this.frame(way, 0)
    this.become(this.jumping(way))
  }

  /** A frame of the leap, the way it jumps. */
  frame (way: 'right' | 'left', n: number): void {
    this.show('jumper-' + way + '-' + n)
  }

  /** Jumping one way ($BEBA left, $BF8E right): LEAPS leaps, each after a pause, two rising frames, the arc, two
   * landing frames; after each leap, off the screen it comes in again, and past NO_MORE it goes up in smoke; after
   * the last it goes up in smoke. */
  * jumping (way: 'right' | 'left'): Turns {
    const dx = way === 'right' ? Jumper.STRIDE : -Jumper.STRIDE
    this.c.countA = Jumper.LEAPS
    do {
      yield * this.waitB(Jumper.PAUSE)
      this.frame(way, 1)
      this.c.x += dx
      this.c.y += Jumper.RISE_FIRST
      yield
      this.frame(way, 2)
      this.c.x += dx
      this.c.y += Jumper.RISE_SECOND
      yield
      for (const [frames, rise] of Jumper.ARC) {
        this.c.countB = frames
        do {
          this.c.x += dx
          this.c.y += rise
          yield
        } while (--this.c.countB !== 0)
      }
      this.frame(way, 1)
      this.c.x += dx
      this.c.y -= Jumper.RISE_SECOND
      yield
      this.frame(way, 0)
      this.c.x += dx
      this.c.y -= Jumper.RISE_FIRST
      yield
      this.landed()
    } while (--this.c.countA !== 0)
    this.become(this.struck())
  }

  /** Landed ($C062): with the camera at NO_MORE or past, up in smoke; off the screen, in again. */
  landed (): void {
    if (this.camera.x >= Jumper.NO_MORE) this.become(this.struck())
    const d = this.fromCamera
    if (d < Jumper.SCREEN_LEFT || d > Jumper.SCREEN_RIGHT) this.comeIn()
  }

  /** Up in smoke ($C084, its death and its touch): harmless and unhittable while the smoke goes through its steps,
   * then whole again, harmful by touch (to go up in smoke again), and in once more. */
  * struck (): Turns {
    this.touches(false)
    this.c.damage = 0
    this.c.energy = 0
    this.c.mode = -1
    this.smoke(0)
    this.size(PlainsKind.SMOKE_SIZE, PlainsKind.SMOKE_SIZE)
    yield * this.burst()
    this.c.mode = 0
    this.c.energy = Jumper.ENERGY
    this.c.damage = Jumper.DAMAGE
    this.size(Jumper.WIDTH, Jumper.HEIGHT_WHOLE)
    this.touches(() => this.struck())
    this.comeIn()
  }
}
