import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import type { Steps } from './CragsKind.ts'

/** The way the giant walks. */
export type Way = 'right' | 'left'

/** A giant's bounds: it walks on to ON, back from BACK when the hero is far, and falls off the edge past EDGE. */
interface Bounds {
  on: number
  back: number
  edge: number
}

/**
 * The giants of the crags' bridges (groups 6 and 7, slot 3, $B5E0; two of them, told apart by their kill flags, 5 and
 * 6, each with its bounds): one stands with its ball on its chain, and each frame looks: far from the hero and past
 * its back bound it walks back; the hero near, by chance, it swings the ball, standing or crouched (always crouched
 * with the hero ducking), the ball flying out and a wave along the ground; short of its forward bound it walks on.
 * Struck (its keeper restores it each time), with no one in slot 0, it staggers back, and past its edge falls off
 * the bridge, gone.
 */
export class Giant extends CragsKind {
  static readonly BOUNDS: Record<number, Bounds> = {
    5: { on: 14016, back: 13812, edge: 13762 },
    6: { on: 13624, back: 12916, edge: 12866 }
  }
  /** The hero far: this far from the camera and more; near: more than NEAR */
  static readonly FAR = 344
  static readonly NEAR = 218
  /** A swing one chance in SWING_CHANCE + 1 out, and standing, not ducking, one in the same again */
  static readonly SWING_CHANCE = 3
  /** The walk: four frames, STEPS steps of STRIDE each */
  static readonly STEPS = 6
  static readonly STRIDE = 2
  static readonly WALK_RIGHT = ['giant-walk-0', 'giant-stand', 'giant-walk-1', 'giant-stand']
  static readonly WALK_LEFT = ['giant-walk-1', 'giant-stand', 'giant-walk-0', 'giant-stand']
  /** The swing standing ($B658): back SWING_BACK, SWING_WAIT frames, the blow, the ball's frame SWING_FORWARD on,
   * SWING_HOLD frames, standing SWING_SETTLE back */
  static readonly SWING_BACK = -6
  static readonly SWING_WAIT = 22
  static readonly SWING_FORWARD = 11
  static readonly SWING_HOLD = 34
  static readonly SWING_SETTLE = -5
  /** The swing crouched ($B6A6): down into the crouch, the same waits, back CROUCH_BACK and CROUCH_WAIT frames
   * before standing up; its blow a line lower */
  static readonly CROUCH: [number, number] = [-7, 15]
  static readonly CROUCH_BACK = -11
  static readonly CROUCH_WAIT = 15
  static readonly CROUCH_LOWER = 1
  /** The blow: the ball into BALL_SLOT and the wave into WAVE_SLOT */
  static readonly BALL_SLOT = 1
  static readonly WAVE_SLOT = 0
  /** The stagger ($B7AA): so many frames of each step back, then standing STAGGER_END on */
  static readonly STAGGER: Array<[number, number]> = [[6, -6], [1, -5], [1, -4], [2, -3], [3, -2], [4, -1]]
  static readonly STAGGER_END: [number, number] = [5, -1]
  /** The fall off the edge ($B8B4): the lines it drops each frame, the last for ever; gone below FALLEN_BELOW */
  static readonly DROPS = [1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8]
  static readonly FALLEN_BELOW = 16904

  /** Staggering or falling (its keeper then lets it be); its speed back in the fall, and how far down the drops */
  declare falling: boolean
  declare speed: number
  declare drop: number

  constructor (...args: ConstructorParameters<typeof CragsKind>) {
    super(...args)
    this.falling = false
    this.speed = 0
    this.drop = 0
  }

  get bounds (): Bounds { return Giant.BOUNDS[this.c.kill] }

  /** Standing ($B5E0): a look each frame. */
  * life (): Turns {
    this.falling = false
    for (;;) {
      this.look()
      yield
    }
  }

  /** The look ($B5F6): far from the hero and past its back bound, back; the hero near, by chance, a swing; short
   * of its forward bound, on. */
  look (): void {
    const d = this.fromCamera
    const x = signed(this.c.x)
    if (d > Giant.FAR && this.bounds.back < x) this.become(this.walking('left'))
    if ((this.random() & Giant.SWING_CHANCE) !== 0 && d > Giant.NEAR) {
      if (!this.hero.ducking && (this.random() & Giant.SWING_CHANCE) !== 0) this.become(this.swinging())
      this.become(this.crouchedSwing())
    }
    if (this.bounds.on > x) this.become(this.walking('right'))
  }

  /** Walking ($B702 right, $B756 left): four frames, STEPS steps each. */
  * walking (way: Way): Turns {
    const stride = way === 'right' ? Giant.STRIDE : -Giant.STRIDE
    for (const frame of way === 'right' ? Giant.WALK_RIGHT : Giant.WALK_LEFT) {
      this.show(frame)
      this.c.countB = Giant.STEPS
      do {
        this.c.x += stride
        yield
      } while (--this.c.countB !== 0)
    }
    yield * this.life()
  }

  /** The swing standing ($B658). */
  * swinging (): Turns {
    this.show('giant-swing-0')
    this.c.x += Giant.SWING_BACK
    yield * this.waitB(Giant.SWING_WAIT)
    this.blow(0)
    yield
    this.show('giant-swing-1')
    this.c.x += Giant.SWING_FORWARD
    yield * this.waitB(Giant.SWING_HOLD)
    this.show('giant-stand')
    this.c.x += Giant.SWING_SETTLE
    yield * this.life()
  }

  /** The swing crouched ($B6A6). */
  * crouchedSwing (): Turns {
    this.show('giant-crouch-0')
    this.c.x += Giant.CROUCH[0]
    this.c.y += Giant.CROUCH[1]
    yield * this.waitB(Giant.SWING_WAIT)
    this.blow(Giant.CROUCH_LOWER)
    yield
    this.show('giant-crouch-1')
    this.c.x += Giant.SWING_FORWARD
    yield * this.waitB(Giant.SWING_HOLD)
    this.show('giant-crouch-0')
    this.c.x += Giant.CROUCH_BACK
    yield * this.waitB(Giant.CROUCH_WAIT)
    this.show('giant-stand')
    this.c.x -= Giant.CROUCH[0]
    this.c.y -= Giant.CROUCH[1]
    yield * this.life()
  }

  /** The blow: the ball and the wave into their slots, so many lines lower than their definitions have them
   * (the original patches the definitions, $B694 and $B6F0). */
  blow (lower: number): void {
    this.spawn(Giant.BALL_SLOT, 'ball')
    this.spawn(Giant.WAVE_SLOT, 'wave')
    this.slot(Giant.BALL_SLOT).y += lower
    this.slot(Giant.WAVE_SLOT).y += lower
  }

  /** Sent staggering by its keeper: it is falling from now until it stands again. */
  fall (): Turns {
    this.falling = true
    return this.staggering()
  }

  /** The stagger ($B7AA): with a cry, each step back checked against the edge, then standing again. */
  * staggering (): Turns {
    this.world.sound(CragsKind.DEATH_SOUND)
    this.show('giant-fall')
    for (const [frames, dx] of Giant.STAGGER) {
      if (frames === 1) {
        this.footing(-dx)
        this.c.x += dx
        yield
        continue
      }
      this.c.countB = frames
      do {
        this.footing(-dx)
        this.c.x += dx
        yield
      } while (--this.c.countB !== 0)
    }
    this.show('giant-stand')
    this.c.x += Giant.STAGGER_END[0]
    this.c.y += Giant.STAGGER_END[1]
    yield * this.life()
  }

  /** A step's footing ($B82A): past the edge it falls, back at the step's speed. */
  footing (speed: number): void {
    if (this.bounds.edge <= signed(this.c.x)) return
    this.speed = speed
    this.drop = 0
    this.become(this.dropping())
  }

  /** The fall ($B8AA, $B8B4): back by its speed and down by the next drop each frame; below FALLEN_BELOW, a frame
   * more and gone. */
  * dropping (): Turns {
    for (;;) {
      const d = Giant.DROPS[this.drop]
      if (this.drop < Giant.DROPS.length - 1) this.drop++
      this.c.x -= this.speed
      this.c.y += d
      if (signed(this.c.y) > Giant.FALLEN_BELOW) {
        yield
        this.vanish()
        return
      }
      yield
    }
  }
}
