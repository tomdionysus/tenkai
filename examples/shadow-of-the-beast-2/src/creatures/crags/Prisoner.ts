import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import type { Steps } from './CragsKind.ts'

/**
 * The prisoner on the lift (group 1's third, slot 2, $CCD6): he crouches in his chains, and once the warder is with
 * him pleads (his cry for help is his talk, notes/talk.md). With the warder struck down he falls free, faster and
 * faster, to the ground, lies there struggling a while, gets up and stands, and from then on answers questions. Struck
 * down himself (the lift's object gone), he is thrown up and falls out of sight, gone for good.
 */
export class Prisoner extends CragsKind {
  /** The fall ($CDBE): step by step, then FALL_STEP a frame; landed at LANDS_BELOW or lower, set at LANDED and
   * LANDED_BACK */
  static readonly FALL: Steps = [[5, 0, 1], [4, 0, 2], [3, 0, 3]]
  static readonly FALL_STEP = 4
  static readonly LANDS_BELOW = 16354
  static readonly LANDED = 16366
  static readonly LANDED_BACK = -8
  /** Freed ($CE20): STRUGGLES struggles of his two lying frames, STRUGGLE_WAIT frames each; up by GETTING_UP and a
   * wait, then up by STANDING_UP; his talk and offers, and his messages (empty ones, not shown by the remake) each
   * MESSAGE_WAIT frames */
  static readonly STRUGGLES = 7
  static readonly STRUGGLE_WAIT = 10
  static readonly GETTING_UP: [number, number] = [8, -26]
  static readonly UP_WAIT = 6
  static readonly STANDING_UP = -10
  static readonly TALK = 54278
  static readonly OFFERS = 54712
  static readonly MESSAGES = 3
  static readonly MESSAGE_WAIT = 240
  /** Struck down ($CCF0): up a little while lying (LYING_HEIGHT high), else back; thrown up and down out of sight */
  static readonly LIFT_SLOT = 0
  static readonly LYING_HEIGHT = 18
  static readonly STRUCK_UP = 16
  static readonly STRUCK_BACK = 8
  static readonly THROWN: Steps = [[1, 0, -3], [1, 0, -3], [4, 0, -2], [5, 0, -1], [6, 0, 0], [5, 0, 1], [4, 0, 2], [3, 0, 3], [1, 0, 4], [1, 0, 4], [1, 0, 5], [20, 0, 6]]

  /** Crouching. */
  life (): Turns { return this.idle() }

  die (): Turns { return this.dying() }

  /** Pleading ($CCDC). */
  * pleading (): Turns {
    this.show('prisoner-pleading')
    this.c.y += 1
    yield * this.idle()
  }

  /** Falling free ($CDBE): faster each step, a look for the ground each frame. */
  * falling (): Turns {
    for (const [frames, dx, dy] of Prisoner.FALL) {
      this.c.countB = frames
      do {
        this.c.x += dx
        this.c.y += dy
        this.landing()
        yield
      } while (--this.c.countB !== 0)
    }
    for (;;) {
      this.c.y += Prisoner.FALL_STEP
      this.landing()
      yield
    }
  }

  /** The look ($CE0A): at the ground, set there and freed. */
  landing (): void {
    if (signed(this.c.y) < Prisoner.LANDS_BELOW) return
    this.c.y = Prisoner.LANDED
    this.c.x += Prisoner.LANDED_BACK
    this.become(this.freed())
  }

  /** Freed ($CE20): with a cry he lies struggling, gets up and stands, and talks. */
  * freed (): Turns {
    this.world.sound(CragsKind.DEATH_SOUND)
    this.show('prisoner-lying-0')
    this.c.countA = Prisoner.STRUGGLES
    do {
      yield * this.waitB(Prisoner.STRUGGLE_WAIT)
      this.show('prisoner-lying-1')
      yield * this.waitB(Prisoner.STRUGGLE_WAIT)
      this.show('prisoner-lying-0')
    } while (--this.c.countA !== 0)
    this.c.x += Prisoner.GETTING_UP[0]
    this.c.y += Prisoner.GETTING_UP[1]
    this.show('prisoner')
    yield * this.waitB(Prisoner.UP_WAIT)
    this.c.y += Prisoner.STANDING_UP
    this.show('prisoner-standing')
    this.c.talk = Prisoner.TALK
    this.c.offers = Prisoner.OFFERS
    for (let n = 0; n < Prisoner.MESSAGES; n++) yield * this.waitB(Prisoner.MESSAGE_WAIT)
    yield * this.idle()
  }

  /** Struck down ($CCF0, $CD98): the lift's object gone; thrown up and falling out of sight, gone for good. (His
   * message, an empty one shown with the lift still there, is not shown by the remake.) */
  * dying (): Turns {
    this.show('prisoner-struck')
    this.world.thing.script = CragsKind.THING_GONE
    if (this.c.h === Prisoner.LYING_HEIGHT) this.c.y -= Prisoner.STRUCK_UP
    else this.c.x -= Prisoner.STRUCK_BACK
    yield * this.flight(Prisoner.THROWN)
    this.kill()
  }
}
