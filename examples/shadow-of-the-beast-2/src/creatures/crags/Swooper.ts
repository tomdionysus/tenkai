import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import type { Steps } from './CragsKind.ts'

/** The way a swooper flies. */
export type Way = 'right' | 'left'

/** A stretch of the swoop: the frame to show (none to keep), the lift before it, and its steps. */
interface Stretch {
  frame: number | null
  lift: number
  steps: Steps
}

/**
 * The swoopers at the hall's door (group 0, slots 0 to 2; $CEA0, $CE9C one that waits first, $D02E one that flies
 * the other way on the same chance): once the camera is past COMES_IN_PAST each comes in, at one of four heights and
 * one of four places by chance, from the west flying right or from the east flying left (which, on a chance, the
 * two kinds take the other way about), swoops up and down across the door and waits to come in again; having flown
 * right it then takes the first kind's way, having flown left the other's. Struck down it leaves points and goes
 * up in the big smoke, out of sight, and its own kind again waits to come in.
 */
export class Swooper extends CragsKind {
  static readonly COMES_IN_PAST = 14554
  /** The places it comes in at, flying right and flying left, and the heights */
  static readonly FROM_WEST = [14896, 14912, 14928, 14944]
  static readonly FROM_EAST = [15088, 15072, 15056, 15040]
  static readonly HEIGHTS = [16452, 16472, 16492, 16512]
  /** Coming in from the east it waits EAST_WAIT frames first */
  static readonly EAST_WAIT = 14
  static readonly ENERGY = 1
  static readonly DAMAGE = 1
  static readonly STRIDE = 2
  /** The swoop: its stretches, each so many frames of a move (rightwards; leftwards the same the other way) */
  static readonly SWOOP: Stretch[] = [
    { frame: null, lift: 0, steps: [[13, 2, -5]] },
    { frame: 1, lift: -5, steps: [[5, 2, -5]] },
    { frame: 2, lift: -7, steps: [[1, 2, -4], [1, 2, -4], [3, 2, -3], [4, 2, -2], [5, 2, -1], [5, 2, 0], [5, 2, 1], [4, 2, 2]] },
    { frame: 1, lift: 7, steps: [[3, 2, 3], [1, 2, 4], [1, 2, 4]] },
    { frame: 0, lift: 5, steps: [[19, 2, 5]] }
  ]
  /** Struck down: over and down by STRUCK_TO, its points into POINTS_SLOT or the other when that is in use, and
   * out of sight by OUT_OF_SIGHT after the smoke */
  static readonly STRUCK_TO: [number, number] = [8, 5]
  static readonly POINTS_SLOT = 11
  static readonly OTHER_POINTS_SLOT = 10
  static readonly OUT_OF_SIGHT = 1000
  /** The one that waits first: its wait */
  static readonly LATE_WAIT = 25

  /** Whether it takes the chance the other way about: its own kind's way, and the way it is on now */
  get own (): boolean { return false }
  get late (): boolean { return false }
  declare mirrored: boolean

  constructor (...args: ConstructorParameters<typeof CragsKind>) {
    super(...args)
    this.mirrored = this.own
  }

  * life (): Turns {
    if (this.late) yield * this.waitB(Swooper.LATE_WAIT)
    yield * this.waiting()
  }

  die (): Turns { return this.dying() }

  /** Waiting to come in ($CEA0, $D02E): a look each frame. */
  * waiting (): Turns {
    for (;;) {
      yield
      this.comeIn()
    }
  }

  /** The look ($CFA6, $CFEA): with the camera past COMES_IN_PAST, in from the west or the east by chance, at a
   * place and a height by chance. */
  comeIn (): void {
    if (signed(this.camera.x) <= Swooper.COMES_IN_PAST) return
    const fromEast = ((this.random() & 1) !== 0) !== this.mirrored
    this.c.x = (fromEast ? Swooper.FROM_EAST : Swooper.FROM_WEST)[this.random() & 3]
    this.c.y = Swooper.HEIGHTS[this.random() & 3]
    this.become(this.swooping(fromEast ? 'left' : 'right'))
  }

  /** The swoop its way ($CEAA right, $D038 left): hittable and harmful, from the east after a wait, through its
   * stretches; then waiting again, the way it flew deciding the chance. */
  * swooping (way: Way): Turns {
    this.c.mode = 0
    this.show('swooper-' + way + '-0')
    this.c.energy = Swooper.ENERGY
    this.c.damage = Swooper.DAMAGE
    if (way === 'left') yield * this.waitB(Swooper.EAST_WAIT)
    const across = way === 'right' ? 1 : -1
    for (const { frame, lift, steps } of Swooper.SWOOP) {
      if (frame !== null) this.show('swooper-' + way + '-' + frame)
      this.c.y += lift
      yield * this.flight(steps.map(([frames, dx, dy]) => [frames, dx * across, dy]))
    }
    this.mirrored = way === 'left'
    yield * this.waiting()
  }

  /** Struck down ($D148, $D162): over and down, its points left, up in the big smoke, out of sight, and its own
   * kind again waiting. */
  * dying (): Turns {
    this.c.x += Swooper.STRUCK_TO[0]
    this.c.y += Swooper.STRUCK_TO[1]
    this.spawn(this.slot(Swooper.POINTS_SLOT).used ? Swooper.OTHER_POINTS_SLOT : Swooper.POINTS_SLOT, 'points-80')
    this.c.mode = -1
    yield * this.smoking('big-smoke', 'countA', 'countB')
    this.c.y += Swooper.OUT_OF_SIGHT
    this.mirrored = this.own
    yield * this.waiting()
  }
}

/** The swooper that waits LATE_WAIT frames before its first look ($CE9C). */
export class LateSwooper extends Swooper {
  get late (): boolean { return true }
}

/** The swooper that takes the chance the other way about ($D02E). */
export class MirroredSwooper extends Swooper {
  get own (): boolean { return true }
}
