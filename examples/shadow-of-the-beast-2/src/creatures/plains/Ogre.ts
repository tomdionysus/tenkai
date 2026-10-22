import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'
import { Blow } from './Blow.ts'

/**
 * The ogre of the plains' east (group 0, $C4F6): it stands at the way on, and each frame considers the hero's
 * distance from the camera: within reach it strikes, a blow at its feet; a little farther it steps left towards him;
 * farther still it walks right, back to its post, by chance, as it does with him behind it. Stepping left past
 * FALLS_AT it falls with a cry, two pieces of the way flying, and the thing lying there goes on to its own end.
 * Struck down it falls to the right and is gone for good.
 */
export class Ogre extends PlainsKind {
  /** The hero's distance from the camera: from REACH it strikes, from STEP_FROM it steps, from WALK_FROM it walks
   * by chance (one in WALK_CHANCE); nearer than REACH it walks */
  static readonly REACH = 406
  static readonly STEP_FROM = 458
  static readonly WALK_FROM = 480
  static readonly WALK_CHANCE = 64
  /** Its post: it walks right only from here or left of it */
  static readonly POST = 21344
  /** Stepping left to here or past, it falls */
  static readonly FALLS_AT = 21064
  /** A walk or a step: four frames, each STEPS steps of STRIDE */
  static readonly WALK = ['ogre-walk-1', 'ogre-walk-2', 'ogre-walk-1', 'ogre-walk-0']
  static readonly STEPS = 6
  static readonly STRIDE = 2
  /** The strike: a step forward, a pause, the blow in slot BLOW_SLOT with a lunge, a pause, a recovery, a pause,
   * back */
  static readonly STRIKE_STEP = 4
  static readonly STRIKE_PAUSE = 14
  static readonly LUNGE: [number, number] = [-24, 22]
  static readonly BLOW_SLOT = 1
  static readonly STRIKE_HOLD = 26
  static readonly RECOVER: [number, number] = [4, -9]
  static readonly RECOVER_WAIT = 6
  static readonly STRIKE_BACK: [number, number] = [16, -13]
  /** Its cry; falling to the right, a lift if it is still wide (a 64-pixel frame) and a hop up, then an arc: so many
   * frames at each drop, with a stride each; and the last drops */
  static readonly CRY = 15
  static readonly WIDE = 8
  static readonly LIFT = 8
  static readonly HOP = 5
  static readonly FALL_RIGHT_ARC: Array<[number, number]> = [
    [1, -4], [1, -3], [1, -3], [3, -2], [4, -1], [5, 0], [5, 1], [4, 2], [3, 3], [1, 4], [1, 4], [1, 5], [1, 6], [50, 7]
  ]
  /** Falling where it stands: the pieces' slots, a hop up, then an arc of drops without a stride but one */
  static readonly PIECE_SLOTS: Array<[number, string]> = [[9, 'piece-left'], [10, 'piece-right']]
  static readonly FALL_ARC: Array<[number, number, number]> = [
    [5, 0, 1], [4, 0, 2], [3, 0, 3], [1, 0, 4], [1, 1, 4], [1, 0, 5], [1, 0, 6], [50, 0, 7]
  ]
  /** Where the thing lying by it goes on to as it falls ($C926: the way's ground levelled, the thing gone), until the
   * sprite object's scripts have names */
  static readonly THING_FALLEN = 51494

  die (): Turns { return this.fallingRight() }

  * life (): Turns {
    for (;;) {
      this.consider()
      yield
    }
  }

  /** A frame's consideration ($C500). */
  consider (): void {
    const d = this.fromCamera
    if (d >= Ogre.REACH) {
      if (d < Ogre.STEP_FROM) this.become(this.striking())
      if (d < Ogre.WALK_FROM) this.become(this.stepping())
      if ((this.random() & (Ogre.WALK_CHANCE - 1)) !== 0) return
    }
    if (signed(this.c.x) <= Ogre.POST) this.become(this.walking())
  }

  /** Stepping left ($C53C), falling at FALLS_AT. */
  * stepping (): Turns {
    for (const frame of Ogre.WALK) {
      this.show(frame)
      this.c.countB = Ogre.STEPS
      do {
        this.c.x -= Ogre.STRIDE
        this.footing()
        yield
      } while (--this.c.countB !== 0)
    }
    this.become(this.life())
  }

  /** A step's footing ($C5A0): at FALLS_AT or past, the thing goes on and it falls. */
  footing (): void {
    if (signed(this.c.x) > Ogre.FALLS_AT) return
    this.world.thing.script = Ogre.THING_FALLEN
    this.become(this.falling())
  }

  /** Walking right ($C5B4). */
  * walking (): Turns {
    for (const frame of Ogre.WALK) {
      this.show(frame)
      this.c.countB = Ogre.STEPS
      do {
        this.c.x += Ogre.STRIDE
        yield
      } while (--this.c.countB !== 0)
    }
    this.become(this.life())
  }

  /** A strike ($C608): the blow spawned at its feet. */
  * striking (): Turns {
    this.show('ogre-strike-0')
    this.c.x += Ogre.STRIKE_STEP
    yield * this.waitB(Ogre.STRIKE_PAUSE)
    this.show('ogre-strike-1')
    this.c.x += Ogre.LUNGE[0]
    this.c.y += Ogre.LUNGE[1]
    this.spawn(Ogre.BLOW_SLOT, 'blow')
    yield * this.waitB(Ogre.STRIKE_HOLD)
    this.show('ogre-strike-2')
    this.c.x += Ogre.RECOVER[0]
    this.c.y += Ogre.RECOVER[1]
    yield * this.waitB(Ogre.RECOVER_WAIT)
    this.show('ogre-walk-0')
    this.c.x += Ogre.STRIKE_BACK[0]
    this.c.y += Ogre.STRIKE_BACK[1]
    this.become(this.life())
  }

  /** Struck down ($C678): its cry, its blow gone at once ($C734), falling to the right, gone for good. */
  * fallingRight (): Turns {
    this.world.sound(Ogre.CRY)
    this.show('ogre-fallen')
    this.creatures.mark(this.c)
    const blow = this.slot(Ogre.BLOW_SLOT)
    if (blow.kind instanceof Blow) this.creatures.send(blow, blow.kind.gone())
    if (this.c.w === Ogre.WIDE) this.c.x += Ogre.LIFT
    this.c.y -= Ogre.HOP
    yield
    for (const [frames, drop] of Ogre.FALL_RIGHT_ARC) {
      this.c.countB = frames
      do {
        this.c.x += Ogre.STRIDE
        this.c.y += drop
        yield
      } while (--this.c.countB !== 0)
    }
    this.kill()
  }

  /** Fallen stepping left ($C74C): the pieces spawned, unhittable, falling where it stands, gone for good. */
  * falling (): Turns {
    this.show('ogre-fallen')
    this.creatures.mark(this.c)
    this.c.mode = 1
    for (const [slot, piece] of Ogre.PIECE_SLOTS) this.spawn(slot, piece)
    this.c.y -= Ogre.HOP
    for (const [frames, stride, drop] of Ogre.FALL_ARC) {
      this.c.countB = frames
      do {
        this.c.x += stride
        this.c.y += drop
        yield
      } while (--this.c.countB !== 0)
    }
    this.kill()
  }
}
