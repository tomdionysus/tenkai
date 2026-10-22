import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import type { Steps } from './KaramoonKind.ts'
import { Pygmy } from './Pygmy.ts'

/**
 * The tree pygmies up in the trees (groups 0 and 1, eight of them told apart by their kill flags, 2 to 9; $D9B8,
 * $D9D4, $DA14, $DA30, $DA32 and $DA4C): each waits out of reach for the camera at its own x, then drops to the
 * ground, and walks its stretch of the way between two bounds, turning about at them and when the hero passes, and
 * throwing (an empty-handed throw: no spear) when he is near. The first of them, once down, walks right and says its
 * message (an empty one); the rest walk left. Struck down one is thrown up and falls, as the guards are.
 */
export class TreePygmy extends Pygmy {
  /** The camera's x each waits for, by its kill flag */
  static readonly DROP_AT: Record<number, number> = { 2: 17364, 3: 17364, 4: 17484, 5: 17484, 6: 17538, 7: 17538, 8: 17710, 9: 17710 }
  /** The bounds of each one's way (right, left), by its kill flag ($D7B0) */
  static readonly BOUNDS: Record<number, [number, number]> = {
    2: [17920, 17480], 3: [17920, 17480], 4: [17920, 17480], 5: [17920, 17480], 6: [18112, 17760], 7: [18112, 17760], 8: [18160, 17760], 9: [18160, 17760]
  }
  /** The one that walks right once down, and the one not drawn with its mask over what is there */
  static readonly WALKS_RIGHT = 2
  static readonly UNMASKED = 6
  /** The drop ($DD68): its frame, a frame still, then DROP_STEPS; hittable, down DROP_END more, DROP_HOLD frames */
  static readonly DROP_STEPS: Steps = [[5, 0, 1], [4, 0, 2], [3, 0, 3], [2, 0, 4], [4, 0, 5]]
  static readonly DROP_END = 24
  static readonly DROP_HOLD = 14
  /** The walk: six frames, each WALK_STEPS steps of a pixel with a look before each, and a step more after (walking
   * right, the wide frames shift it back and forward instead) */
  static readonly WALK_STEPS = 5
  static readonly RIGHT_SHIFTS = [1, -15, 17, 1, -15, 16]
  /** Walking left ($DCD8): at its left bound or before it turns; the camera past its right bound less BOUND_BACK_LEFT
   * it walks on; the hero farther than FAR_LEFT it walks on, nearer than TURN_LEFT it turns, between it throws.
   * Walking right ($DB5E): at its right bound or past it turns; the camera before its left bound less BOUND_BACK_RIGHT
   * it walks on; the hero nearer than NEAR_RIGHT it walks on, farther than TURN_RIGHT it turns, between it throws */
  static readonly BOUND_BACK_LEFT = 392
  static readonly FAR_LEFT = 419
  static readonly TURN_LEFT = 381
  static readonly BOUND_BACK_RIGHT = 376
  static readonly NEAR_RIGHT = 348
  static readonly TURN_RIGHT = 383
  /** A throw walking: the first frame down THROW_STEP, PAUSE frames, the second down THROW_STEP more (facing left,
   * back by WIDE_BACK), PAUSE frames, standing again (forward) and up THROW_UP, THROW_HOLD frames */
  static readonly THROW_STEP = 2
  static readonly THROW_HOLD = 40

  /** The bounds of its way: right and left. */
  get bounds (): [number, number] { return TreePygmy.BOUNDS[this.c.kill] }

  /** In the tree ($D9B8 and the rest): waiting for the camera at its x. */
  * life (): Turns {
    if (this.c.kill !== TreePygmy.UNMASKED) this.c.flag = 1
    const at = TreePygmy.DROP_AT[this.c.kill]
    for (;;) {
      if (this.camera.x === at) this.become(this.dropping())
      yield
    }
  }

  /** Dropping to the ground ($D9F0, $DA68, $DD68), then walking right or left. */
  * dropping (): Turns {
    const way = this.facingRight ? 'right' : 'left'
    this.show('pygmy-' + way + '-drop')
    yield
    yield * this.flight(TreePygmy.DROP_STEPS)
    this.c.mode = 0
    this.c.y += TreePygmy.DROP_END
    this.show('pygmy-' + way + '-stand')
    yield * this.pause(TreePygmy.DROP_HOLD)
    if (this.c.kill === TreePygmy.WALKS_RIGHT) this.become(this.walkingRight())
    this.become(this.walkingLeft())
  }

  /** Walking left ($DC0E; from the walk's first frame, $DC1A): standing and a step, then the walk's frames, each
   * with its steps and a look before each, and a step more. */
  * walkingLeft (fromFrames = false): Turns {
    if (!fromFrames) {
      this.show('pygmy-left-stand')
      this.c.x -= 1
    }
    for (;;) {
      for (let n = 0; n < TreePygmy.RIGHT_SHIFTS.length; n++) {
        this.show('pygmy-left-walk-' + n)
        for (let k = 0; k < TreePygmy.WALK_STEPS; k++) {
          this.lookWalkingLeft()
          yield
          this.c.x -= 1
        }
        this.c.x -= 1
      }
    }
  }

  /** A look walking left ($DCD8). */
  lookWalkingLeft (): void {
    const [right, left] = this.bounds
    if (signed(this.c.x) <= left) this.become(this.turningToRight())
    if (signed(right - TreePygmy.BOUND_BACK_LEFT) <= signed(this.camera.x)) return
    const d = this.fromCamera
    if (d > TreePygmy.FAR_LEFT) return
    if (d < TreePygmy.TURN_LEFT) this.become(this.turningToRight())
    this.become(this.throwingWalkingLeft())
  }

  /** Turning about to walk right ($DA74). */
  * turningToRight (): Turns {
    this.show('pygmy-left-turn')
    yield * this.hold(Pygmy.TURN_HOLD)
    this.show('pygmy-right-turn')
    yield * this.hold(Pygmy.TURN_HOLD)
    yield * this.walkingRight()
  }

  /** Walking right ($DA94; from the walk's first frame, $DAA0): as walking left, the wide frames shifted. */
  * walkingRight (fromFrames = false): Turns {
    if (!fromFrames) {
      this.show('pygmy-right-stand')
      this.c.x += 1
    }
    for (;;) {
      for (let n = 0; n < TreePygmy.RIGHT_SHIFTS.length; n++) {
        this.show('pygmy-right-walk-' + n)
        for (let k = 0; k < TreePygmy.WALK_STEPS; k++) {
          this.lookWalkingRight()
          yield
          this.c.x += 1
        }
        this.c.x += TreePygmy.RIGHT_SHIFTS[n]
      }
    }
  }

  /** A look walking right ($DB5E). */
  lookWalkingRight (): void {
    const [right, left] = this.bounds
    if (signed(this.c.x) >= right) this.become(this.turningToLeft())
    if (signed(left - TreePygmy.BOUND_BACK_RIGHT) >= signed(this.camera.x)) return
    const d = this.fromCamera
    if (d < TreePygmy.NEAR_RIGHT) return
    if (d > TreePygmy.TURN_RIGHT) this.become(this.turningToLeft())
    this.become(this.throwingWalkingRight())
  }

  /** Turning about to walk left ($DBEE). */
  * turningToLeft (): Turns {
    this.show('pygmy-right-turn')
    yield * this.hold(Pygmy.TURN_HOLD)
    this.show('pygmy-left-turn')
    yield * this.hold(Pygmy.TURN_HOLD)
    yield * this.walkingLeft()
  }

  /** A throw walking left ($DD20), then the walk again. */
  * throwingWalkingLeft (): Turns {
    this.show('pygmy-left-throw-0')
    this.c.y += TreePygmy.THROW_STEP
    yield * this.pause(Pygmy.PAUSE)
    this.c.x -= Pygmy.WIDE_BACK
    this.c.y += TreePygmy.THROW_STEP
    this.show('pygmy-left-throw-1')
    yield * this.pause(Pygmy.PAUSE)
    this.show('pygmy-left-stand')
    this.c.x += Pygmy.WIDE_BACK
    this.c.y -= Pygmy.THROW_UP
    yield * this.pause(TreePygmy.THROW_HOLD)
    this.become(this.walkingLeft(true))
  }

  /** A throw walking right ($DBA6), then the walk again. */
  * throwingWalkingRight (): Turns {
    this.show('pygmy-right-throw-0')
    this.c.y += TreePygmy.THROW_STEP
    yield * this.pause(Pygmy.PAUSE)
    this.c.y += TreePygmy.THROW_STEP
    this.show('pygmy-right-throw-1')
    yield * this.pause(Pygmy.PAUSE)
    this.show('pygmy-right-stand')
    this.c.y -= Pygmy.THROW_UP
    yield * this.pause(TreePygmy.THROW_HOLD)
    this.become(this.walkingRight(true))
  }
}
