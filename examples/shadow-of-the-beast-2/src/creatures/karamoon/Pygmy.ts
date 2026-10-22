import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import type { Steps } from './KaramoonKind.ts'

/**
 * The tree pygmies that stand guard in the wood (group 0's first, in slot 0, who talks; group 2's three, slots 1 to
 * 3; $D840): one stands facing left, and with the hero near enough throws a spear at him when none of its is in the
 * air; passed, it turns to face right and throws that way, and turns back as he passes again. Struck down it is
 * thrown up and falls, gone for good.
 */
export class Pygmy extends KaramoonKind {
  /** The spears' slot */
  static readonly SPEAR_SLOT = 11
  /** Facing left it throws with the hero THROW_LEFT_FROM to THROW_LEFT_TO from the camera, and turns nearer; facing
   * right it throws from THROW_RIGHT_FROM to under THROW_RIGHT_TO, and turns back from there */
  static readonly THROW_LEFT_FROM = 382
  static readonly THROW_LEFT_TO = 476
  static readonly THROW_RIGHT_FROM = 292
  static readonly THROW_RIGHT_TO = 382
  /** A throw: up a line, the arm raised PAUSE frames, the throw (facing left, back by WIDE_BACK and down THROW_DOWN;
   * facing right down only), the spear, PAUSE frames, standing again (forward, and up THROW_UP), then AFTER_THROW
   * frames looking before the look goes on uncounted */
  static readonly PAUSE = 10
  static readonly WIDE_BACK = 16
  static readonly THROW_DOWN = 5
  static readonly THROW_UP = 4
  static readonly AFTER_THROW = 40
  /** Turning: each of its two frames held TURN_HOLD frames */
  static readonly TURN_HOLD = 4
  /** Struck down: back by STRUCK_BACK, a frame still, then thrown up and falling */
  static readonly STRUCK_BACK = 8
  static readonly TUMBLE: Steps = [[1, 0, -3], [1, 0, -3], [4, 0, -2], [5, 0, -1], [6, 0, 0], [5, 0, 1], [4, 0, 2], [3, 0, 3], [1, 0, 4], [1, 0, 4], [1, 0, 5], [20, 0, 6]]

  /** Whether it faces right: its frame is one of the right-facing set (the original compares the frames'
   * addresses). */
  get facingRight (): boolean { return (this.frameName() ?? '').startsWith('pygmy-right') }

  life (): Turns { return this.standingLeft() }

  die (): Turns { return this.tumbling() }

  /** Standing facing left ($D840). */
  * standingLeft (): Turns {
    for (;;) {
      this.lookLeft()
      yield
    }
  }

  /** A look facing left ($D8A4). */
  lookLeft (): void {
    const d = this.fromCamera
    if (d > Pygmy.THROW_LEFT_TO) return
    if (d < Pygmy.THROW_LEFT_FROM) this.become(this.turningRight())
    if (!this.slot(Pygmy.SPEAR_SLOT).used) this.become(this.throwingLeft())
  }

  /** A throw to the left ($D7F0, $D84A, $D81E). */
  * throwingLeft (): Turns {
    this.c.y -= 1
    this.show('pygmy-left-stand-throw-0')
    yield * this.pause(Pygmy.PAUSE)
    this.show('pygmy-left-stand-throw-1')
    this.c.x -= Pygmy.WIDE_BACK
    this.c.y += Pygmy.THROW_DOWN
    if (!this.slot(Pygmy.SPEAR_SLOT).used) this.spawn(Pygmy.SPEAR_SLOT, 'pygmy-spear-left')
    yield * this.pause(Pygmy.PAUSE)
    this.show('pygmy-left-stand')
    this.c.x += Pygmy.WIDE_BACK
    this.c.y -= Pygmy.THROW_UP
    this.c.countB = Pygmy.AFTER_THROW
    do {
      this.lookLeft()
      yield
    } while (--this.c.countB !== 0)
    this.become(this.standingLeft())
  }

  /** Turning to face right ($D946), then standing so ($D93C). */
  * turningRight (): Turns {
    this.show('pygmy-left-turn')
    yield * this.hold(Pygmy.TURN_HOLD)
    this.show('pygmy-right-turn')
    yield * this.hold(Pygmy.TURN_HOLD)
    this.show('pygmy-right-stand')
    yield * this.standingRight()
  }

  * standingRight (): Turns {
    for (;;) {
      this.lookRight()
      yield
    }
  }

  /** A look facing right ($D8CC). */
  lookRight (): void {
    const d = this.fromCamera
    if (d < Pygmy.THROW_RIGHT_FROM) return
    if (d >= Pygmy.THROW_RIGHT_TO) this.become(this.turningLeft())
    if (!this.slot(Pygmy.SPEAR_SLOT).used) this.become(this.throwingRight())
  }

  /** A throw to the right ($D8EC, $D966, $D91A). */
  * throwingRight (): Turns {
    this.c.y -= 1
    this.show('pygmy-right-stand-throw-0')
    yield * this.pause(Pygmy.PAUSE)
    this.show('pygmy-right-stand-throw-1')
    this.c.y += Pygmy.THROW_DOWN
    if (!this.slot(Pygmy.SPEAR_SLOT).used) this.spawn(Pygmy.SPEAR_SLOT, 'pygmy-spear-right')
    yield * this.pause(Pygmy.PAUSE)
    this.show('pygmy-right-stand')
    this.c.y -= Pygmy.THROW_UP
    this.c.countB = Pygmy.AFTER_THROW
    do {
      this.lookRight()
      yield
    } while (--this.c.countB !== 0)
    this.become(this.standingRight())
  }

  /** Turning back to face left ($D7D0). */
  * turningLeft (): Turns {
    this.show('pygmy-right-turn')
    yield * this.hold(Pygmy.TURN_HOLD)
    this.show('pygmy-left-turn')
    yield * this.hold(Pygmy.TURN_HOLD)
    this.show('pygmy-left-stand')
    this.become(this.standingLeft())
  }

  /** Struck down ($DDF2, $DDFA, $DE26): thrown up the way it faces, falling, gone for good. */
  * tumbling (): Turns {
    this.world.sound(KaramoonKind.DEATH_SOUND)
    this.show(this.facingRight ? 'tumble-right' : 'tumble-left')
    this.c.x -= Pygmy.STRUCK_BACK
    yield
    yield * this.flight(Pygmy.TUMBLE)
    this.kill()
  }
}
