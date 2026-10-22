import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The climbers either side of the hall's door (group 8, slots 0 and 1; $B2BA the left one and $B414 the right): each
 * creeps down from the top of its wall a line a frame, its two frames turn and turn about, and from the top again
 * after CYCLES of them; passing the hero's height, by chance, when the slots for them are free, it throws three shots
 * across the door, one up, one level, one down.
 */
export abstract class Climber extends CragsKind {
  /** Where it climbs from: its x, and the top */
  abstract readonly from: number
  static readonly TOP = 16896
  /** Its side's shots, and the first of the three slots they go into */
  abstract readonly shot: string
  abstract readonly shotSlot: number
  /** Its frames, by its side */
  abstract readonly frames: string
  /** The climb: so many cycles of its two frames (each side its own), STEPS lines each */
  abstract readonly cycles: number
  static readonly STEPS = 6
  /** It throws between SHOT_FROM and SHOT_TO below the camera, one chance in SHOT_CHANCE + 1 */
  static readonly SHOT_FROM = 88
  static readonly SHOT_TO = 92
  static readonly SHOT_CHANCE = 3

  /** Where it climbs from ($B32A, $B484), with what it holds there. */
  start (): void {
    this.c.x = this.from
    this.c.y = Climber.TOP
  }

  /** Climbing ($B2BA, $B414): from the top, its frames turn about every STEPS lines, its cycles over, then the top
   * again. */
  * life (): Turns {
    for (;;) {
      this.show(this.frames + '-0')
      this.start()
      this.c.countA = this.cycles
      do {
        yield * this.creeping()
        this.show(this.frames + '-1')
        yield * this.creeping()
        this.show(this.frames + '-0')
      } while (--this.c.countA !== 0)
    }
  }

  * creeping (): Turns {
    this.c.countB = Climber.STEPS
    do {
      this.c.y += 1
      yield
      this.aim()
    } while (--this.c.countB !== 0)
  }

  /** A look each line ($B300, $B45A): with its shots' first slot free and the camera's y SHOT_FROM to SHOT_TO above
   * it, by chance, it throws. */
  aim (): void {
    if (this.slot(this.shotSlot).used) return
    const below = signed(this.c.y - this.camera.y)
    if (below < Climber.SHOT_FROM || below > Climber.SHOT_TO) return
    if ((this.random() & Climber.SHOT_CHANCE) === 0) this.become(this.throwing())
  }

  /** The three shots into their slots ($B344, $B48C), then the climb from the top. */
  * throwing (): Turns {
    this.spawn(this.shotSlot, this.shot + '-up')
    this.spawn(this.shotSlot + 1, this.shot)
    this.spawn(this.shotSlot + 2, this.shot + '-down')
    yield * this.life()
  }
}

/** The climber on the door's left: it throws its shots rightwards, and holds the camera's right wall at the door. */
export class ClimberLeft extends Climber {
  readonly from = 14844
  readonly cycles = 14
  readonly shot = 'shot-right'
  readonly shotSlot = 2
  readonly frames = 'climber-left'
  /** The wall: its x, for the camera's y in the range */
  static readonly WALL_X = 14526
  static readonly WALL_Y: [number, number] = [16786, 16900]

  start (): void {
    super.start()
    this.world.setWall('right', ClimberLeft.WALL_X, ...ClimberLeft.WALL_Y)
  }
}

/** The climber on the door's right: it throws its shots leftwards. */
export class ClimberRight extends Climber {
  readonly from = 14936
  readonly cycles = 8
  readonly shot = 'shot-left'
  readonly shotSlot = 5
  readonly frames = 'climber-right'
}
