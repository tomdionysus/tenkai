import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { Egg } from './Egg.ts'
import { Hatchling } from './Hatchling.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import { Rider } from './Rider.ts'

/** The way the mount walks. */
export type Way = 'right' | 'left'

/**
 * The mount with its rider (groups 5 and 6, slot 1, $BE76; the rider in slot 2 moves with it, and the link in slot 0
 * makes their lives one): it walks its ground right and left, bobbing, and at the end of each walk's cycle, when a
 * slot is free for one, rears and throws an egg while the rider hides; in the ground's upper part the rider then
 * throws a spear. Struck down it drops the blades it carried, and from where it lies eight hatchlings fly, itself one
 * of them.
 */
export class Mount extends KaramoonKind {
  static readonly RIDER_SLOT = 2
  static readonly SPEAR_SLOT = 10
  /** The slots its eggs go into: from EGG_FROM to EGG_TO, one more in the lower part */
  static readonly EGG_FROM = 5
  static readonly EGG_TO = 9
  static readonly EGG_TO_LOWER = 10
  /** The walk: six frames, each after a bob and with STEPS steps of STRIDE */
  static readonly BOB = [-3, 1, 2, -3, 1, 2]
  static readonly STEPS = 5
  static readonly STRIDE = 2
  /** Rearing: up by REAR_RISE, the egg thrown, REAR_WAIT frames a frame, down by REAR_DIP and then REAR_DROP */
  static readonly REAR_RISE = 30
  static readonly REAR_WAIT = 8
  static readonly REAR_DIP = 2
  static readonly REAR_DROP = 28
  /** The rider's throw after a rear: SPEAR_WAIT frames, the spear, SPEAR_AFTER frames more */
  static readonly SPEAR_WAIT = 4
  static readonly SPEAR_AFTER = 6
  /** Walking right it turns about from TURN_LEFT_FROM, in the lower part or TURN_LEFT_FAR or more from the camera;
   * walking left it turns at TURN_RIGHT_TO or before, and nearer the camera than TURN_RIGHT_FAR in the upper part */
  static readonly TURN_LEFT_FROM = 19426
  static readonly TURN_LEFT_FAR = 410
  static readonly TURN_RIGHT_TO = 19082
  static readonly TURN_RIGHT_FAR = 346
  /** In the lower part it rears walking left only from here */
  static readonly REAR_LEFT_FROM = 19300
  /** Struck down: where it lies, and where the blades lie; the hatchlings' slots (in the order of their definitions)
   * and the bonus's; its own place as a hatchling from where it lies, and its damage then */
  static readonly FALLEN_Y = 16317
  static readonly BLADES_Y = 16364
  static readonly HATCHLING_SLOTS = [0, 2, 5, 6, 7, 8, 9]
  static readonly BONUS_SLOT = 10
  static readonly HATCH_AT: [number, number] = [16, 50]
  static readonly HATCH_DAMAGE = 6

  life (): Turns { return this.walking('right') }

  die (): Turns { return this.dying() }

  /** Walking one way ($BE76, $BF24): the walk's frames, a bob and STEPS steps each; before the last frame's steps it
   * rears when a slot is free for an egg, and after them it may turn about. */
  * walking (way: Way, started = false): Turns {
    if (!started) this.show('mount-' + way + '-0')
    for (;;) {
      for (let n = 1; n < Mount.BOB.length; n++) {
        this.show('mount-' + way + '-' + n)
        this.c.y += Mount.BOB[n - 1]
        yield * this.steps(way)
      }
      this.show('mount-' + way + '-0')
      this.c.y += Mount.BOB[Mount.BOB.length - 1]
      this.rear(way)
      yield * this.tail(way)
    }
  }

  /** The last steps of a walk's cycle ($BF0C, $BFBA), then a look whether to turn about, then the cycle again. */
  * tail (way: Way): Turns {
    yield * this.steps(way)
    this.turn(way)
    this.become(this.walking(way, true))
  }

  * steps (way: Way): Turns {
    this.c.countB = Mount.STEPS
    do {
      this.c.x += way === 'right' ? Mount.STRIDE : -Mount.STRIDE
      yield
    } while (--this.c.countB !== 0)
  }

  /** Before the last steps ($BFD2, $C064): walking left in the lower part only from REAR_LEFT_FROM; with a slot free
   * for an egg, the rider hides and it rears. */
  rear (way: Way): void {
    if (way === 'left' && this.lower && signed(this.c.x) < Mount.REAR_LEFT_FROM) return
    const slot = this.freeEggSlot()
    if (slot === null) return
    this.tellRider((r) => r.hiding(way))
    this.become(this.rearing(way, slot))
  }

  /** The first free slot for an egg, or null. */
  freeEggSlot (): number | null {
    const last = this.lower ? Mount.EGG_TO_LOWER : Mount.EGG_TO
    for (let n = Mount.EGG_FROM; n <= last; n++) if (!this.slot(n).used) return n
    return null
  }

  /** The rider sent on in a behaviour of its own. */
  tellRider (what: (rider: Rider) => Turns): void {
    const r = this.slot(Mount.RIDER_SLOT)
    if (r.kind instanceof Rider) this.creatures.send(r, what(r.kind))
  }

  /** Rearing ($C200, $C33A): up, the egg thrown into its slot with its landings by chance, down again; then, in the
   * upper part with the spear's slot free, the rider throws. */
  * rearing (way: Way, slot: number): Turns {
    this.show('mount-rear-' + way + '-0')
    this.c.y -= Mount.REAR_RISE
    this.spawn(slot, 'egg-' + way)
    const egg = this.slot(slot)
    if (egg.kind instanceof Egg) egg.kind.landings = this.random() & 7
    yield * this.waitB(Mount.REAR_WAIT)
    this.show('mount-rear-' + way + '-1')
    this.c.y += Mount.REAR_DIP
    yield * this.waitB(Mount.REAR_WAIT)
    this.show('mount-' + way + '-0')
    this.c.y += Mount.REAR_DROP
    if (!this.lower && !this.slot(Mount.SPEAR_SLOT).used) {
      this.tellRider((r) => r.throwing(way))
      this.become(this.spearing(way))
    }
    this.become(this.tail(way))
  }

  /** The rider's throw ($C270, $C282): after SPEAR_WAIT frames the spear into its slot, SPEAR_AFTER frames more. */
  * spearing (way: Way): Turns {
    yield * this.waitB(Mount.SPEAR_WAIT)
    this.spawn(Mount.SPEAR_SLOT, 'rider-spear-' + way)
    yield * this.waitB(Mount.SPEAR_AFTER)
    this.become(this.tail(way))
  }

  /** After the last steps ($C016, $C0AE): turned about, the rider with it. */
  turn (way: Way): void {
    const d = this.fromCamera
    const x = signed(this.c.x)
    if (way === 'right') {
      if (!this.lower && d < Mount.TURN_LEFT_FAR) return
      if (x < Mount.TURN_LEFT_FROM) return
    } else if ((this.lower || d >= Mount.TURN_RIGHT_FAR) && x > Mount.TURN_RIGHT_TO) {
      return
    }
    const other: Way = way === 'right' ? 'left' : 'right'
    this.tellRider((r) => r.riding(other))
    this.become(this.walking(other))
  }

  /** Struck down ($C81A, $C9F6, $CC0C): it drops the blades it carried (the sprite object, lying at BLADES_Y) and lies
   * at FALLEN_Y; a hatchling from then on (struck and touched as one), it spawns seven more about it and the bonus,
   * and flies from where it lies, each given its path and speed; its kill flag set. (The original also writes the
   * blades' x into their sprite's data; the remake draws the object from its place.) */
  * dying (): Turns {
    this.world.startThing('blades', this.c.x, this.c.y)
    this.c.y = Mount.FALLEN_Y
    const self = new Hatchling(this.c, this.creatures)
    this.c.kind = self
    this.touches(() => self.touched())
    this.world.thing.y = Mount.BLADES_Y
    Mount.HATCHLING_SLOTS.forEach((slot, n) => this.spawn(slot, 'hatchling-' + n))
    this.spawn(Mount.BONUS_SLOT, 'bonus')
    this.show('hatchling')
    this.c.x += Mount.HATCH_AT[0]
    this.c.y += Mount.HATCH_AT[1]
    this.c.energy = 1
    this.c.flag = 1
    this.c.damage = Mount.HATCH_DAMAGE
    Hatchling.PATH_SLOTS.forEach((slot, n) => {
      const h = this.slot(slot)
      if (h.kind instanceof Hatchling) h.kind.follow(n)
    })
    this.creatures.mark(this.c)
    this.become(self.flying())
  }
}
