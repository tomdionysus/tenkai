import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { Hatched } from './Hatched.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import type { Steps } from './KaramoonKind.ts'

/**
 * The mount's eggs (thrown as it rears, $C460 right and $C474 left; spawned $C408 and $C434): one flies off at
 * EGG_STEP a frame until it lands on one of the ledges of its ground, flattens, and after a while hatches: a
 * hatchling that flies up and off, left or right by chance, to land on a ledge again, flatten and hatch once more;
 * each landing counts, and past its landings (given it by the mount, by chance) it sinks into the ground.
 */
export class Egg extends Hatched {
  /** Its flight: so much across its way, and down, a frame */
  static readonly EGG_STEP = 5
  /** The ledges: the ground's y, and the x from and to; only the first LEDGES_LOWER in the lower part */
  static readonly LEDGES: Array<[number, number, number]> = [
    [16448, 19216, 19328], [16512, 19344, 19504], [16544, 19564, 19600], [16576, 19657, 19696], [16576, 19088, 19161],
    [16640, 16384, 20480], [16384, 19010, 19536]
  ]
  static readonly LEDGES_LOWER = 6
  /** A ledge within so many lines below its feet is landed on */
  static readonly LANDING_REACH = 5
  /** Landing as an egg: three frames of flattening its way, FLATTEN_WAIT frames each, dropping by FLATTEN_DROPS;
   * then flat, and down FLAT_DROP */
  static readonly FLATTEN_WAIT = 3
  static readonly FLATTEN_DROPS = [7, 6, 10]
  static readonly FLAT_DROP = 2
  /** Hatching: after HATCH_WAIT frames flat, the hatch's frames HATCH_WAIT_EACH frames apart (the last one frame),
   * each after its move; then one more move and a frame, and the hatchling */
  static readonly HATCH_WAIT = 40
  static readonly HATCH_WAIT_EACH = 2
  static readonly HATCH_MOVES: Array<[number, number]> = [[0, -5], [0, -8], [8, -6], [0, -3]]
  static readonly HATCH_LAST_RISE = 4
  /** Which way the hatchling flies ($C6C4): half the time right; one time in four left from LEFT_FROM for the
   * camera's part; one in four left past LEFT_PAST */
  static readonly LEFT_FROM_UPPER = 19060
  static readonly LEFT_FROM_LOWER = 19124
  static readonly LEFT_PAST = 19600
  /** The hatchling's flight up and over, right or left, then on at FLIGHT_STRIDE across and FLIGHT_DROP down a
   * frame, landing where it can */
  static readonly FLIGHT_RIGHT: Steps = [[3, 2, -5], [2, 2, -4], [3, 2, -3], [4, 2, -2], [5, 2, -1], [5, 2, 0], [5, 2, 1], [4, 2, 2], [3, 2, 3], [2, 2, 4]]
  static readonly FLIGHT_LEFT: Steps = [[4, -2, -5], [2, -2, -4], [3, -2, -3], [4, -2, -2], [5, -2, -1], [5, -2, 0], [5, -2, 1], [4, -2, 2], [3, -2, 3], [2, -2, 4]]
  static readonly FLIGHT_STRIDE = 2
  static readonly FLIGHT_DROP = 5
  /** Landed as a hatchling ($C488): back and down by LANDING; LANDED_WAIT frames; flat again and down LANDED_DROP */
  static readonly LANDING: [number, number] = [-8, 5]
  static readonly LANDED_WAIT = 3
  static readonly LANDED_DROP = 7

  /** The way it was thrown, and the landings it has left as a hatchling */
  declare way: 'right' | 'left'
  declare landings: number

  constructor (...args: ConstructorParameters<typeof Hatched>) {
    super(...args)
    this.way = 'right'
    this.landings = 0
  }

  /** Thrown ($C460, $C474): off its way, looking for a ledge each frame. */
  * life (): Turns {
    this.way = this.shows('egg-right-0') ? 'right' : 'left'
    this.world.sound(KaramoonKind.THROW_SOUND)
    for (;;) {
      this.c.x += this.way === 'right' ? Egg.EGG_STEP : -Egg.EGG_STEP
      this.c.y += Egg.EGG_STEP
      this.land()
      yield
    }
  }

  /** A look for a ledge under it ($C70C): on one within LANDING_REACH below its feet it drops onto it; an egg (a wide
   * frame), its x moved along by the drop the way its frame faces, flattens; a hatchling has landed. */
  land (): void {
    const x = signed(this.c.x)
    const feet = signed(this.c.y + this.c.h)
    const n = this.lower ? Egg.LEDGES_LOWER : Egg.LEDGES.length
    for (let k = 0; k < n; k++) {
      const [y, from, to] = Egg.LEDGES[k]
      const drop = signed(y - feet)
      if (drop < 0 || drop >= Egg.LANDING_REACH || x < from || x > to) continue
      this.c.y += drop
      if (this.c.w !== Hatched.WIDE) this.become(this.landed())
      this.c.x += this.shows('egg-right-0') ? drop : -drop
      this.become(this.flattening())
    }
  }

  /** Flattening on a ledge ($C4E4): the egg's three frames its way, dropping; then flat, to hatch. */
  * flattening (): Turns {
    for (let n = 0; n < Egg.FLATTEN_DROPS.length; n++) {
      this.show('egg-' + this.way + '-' + (n + 1))
      this.c.y += Egg.FLATTEN_DROPS[n]
      yield * this.waitB(Egg.FLATTEN_WAIT)
    }
    this.show('egg-flat')
    this.c.y += Egg.FLAT_DROP
    yield * this.hatching()
  }

  /** Flat, then hatching ($C51A): the hatch's frames, then the hatchling, off up and over one way or the other, and
   * on until it lands. */
  * hatching (): Turns {
    yield * this.waitB(Egg.HATCH_WAIT)
    for (let n = 0; n < Egg.HATCH_MOVES.length; n++) {
      this.c.x += Egg.HATCH_MOVES[n][0]
      this.c.y += Egg.HATCH_MOVES[n][1]
      this.show('hatch-' + n)
      if (n < Egg.HATCH_MOVES.length - 1) yield * this.waitB(Egg.HATCH_WAIT_EACH)
      else yield
    }
    this.c.y -= Egg.HATCH_LAST_RISE
    yield
    this.show('hatchling')
    this.c.countB = 0
    const way = this.flightWay()
    yield * this.flight(way === 'right' ? Egg.FLIGHT_RIGHT : Egg.FLIGHT_LEFT)
    for (;;) {
      this.c.x += way === 'right' ? Egg.FLIGHT_STRIDE : -Egg.FLIGHT_STRIDE
      this.c.y += Egg.FLIGHT_DROP
      this.land()
      yield
    }
  }

  /** Which way the hatchling flies off ($C6C4). */
  flightWay (): 'right' | 'left' {
    const r = this.random() & 3
    const x = signed(this.c.x)
    if (r >= 2) return 'right'
    if (r === 1) return x >= (this.lower ? Egg.LEFT_FROM_LOWER : Egg.LEFT_FROM_UPPER) ? 'left' : 'right'
    return x > Egg.LEFT_PAST ? 'left' : 'right'
  }

  /** Landed as a hatchling ($C488, $C4A8): its landed frame, back and down; one landing fewer, and past its landings
   * it sinks; else after LANDED_WAIT frames it is an egg again, flat, and down, to hatch once more. */
  * landed (): Turns {
    this.show('hatchling-landed')
    this.c.x += Egg.LANDING[0]
    this.c.y += Egg.LANDING[1]
    if (--this.landings < 0) this.become(this.sinking())
    yield * this.waitB(Egg.LANDED_WAIT)
    this.show('egg-flat')
    this.c.y += Egg.LANDED_DROP
    yield * this.hatching()
  }
}
