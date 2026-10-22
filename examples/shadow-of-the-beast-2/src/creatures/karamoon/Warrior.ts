import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import type { Steps } from './KaramoonKind.ts'

/** The way the warrior walks. */
type Way = 'left' | 'right'

/**
 * The warrior at the wood's end (group 2, slot 0, $DF8A): it walks left towards the hero, and as it comes near him
 * slows, turns about and throws a dart as it goes back the other way, speeding up; farther off it throws as it
 * walks; walking right past the hero it turns about and throws again. Beyond its ground to the west it walks on a
 * while and is gone; to the east it goes off up and away. Struck down it breaks in two, each half flying its own way.
 */
export class Warrior extends KaramoonKind {
  static readonly DART_SLOT = 5
  static readonly HALF_SLOT = 4
  /** Its ground: between WEST and EAST; outside them walking left it goes on OFF_CYCLES cycles and is gone; walking
   * right at EAST or past it goes off up and right, gone with the camera OFF_BELOW lines or more below it */
  static readonly WEST = 18072
  static readonly EAST = 18688
  static readonly OFF_CYCLES = 20
  static readonly OFF_BELOW = 56
  /** Walking left: within NEAR_LEFT of the camera it turns about and throws right; THROW_LEFT_FROM or more away,
   * with the dart's slot free, it throws left. Walking right: FAR_RIGHT or more away it turns about and throws left;
   * within NEAR_RIGHT, with the slot free, it throws right */
  static readonly NEAR_LEFT = 296
  static readonly THROW_LEFT_FROM = 386
  static readonly FAR_RIGHT = 442
  static readonly NEAR_RIGHT = 352
  /** The walk: each frame WALK_STEPS steps of STRIDE */
  static readonly WALK_STEPS = 4
  static readonly STRIDE = 4
  /** Off up and away: each step up as well as across */
  static readonly CLIMB = 4
  /** Slowing (the moves times its way): so many frames of each, with its frames between; turning: a shift forward,
   * the two turn frames TURN_HOLD frames each, back again */
  static readonly SLOWING: Steps[] = [[[4, 3, 0]], [[4, 2, 0]], [[1, 2, 0], [3, 1, 0]], [[3, 1, 0]]]
  static readonly TURN_SHIFT = 8
  static readonly TURN_HOLD = 4
  /** A throw: the throw's frame down a line, so many frames of each move (times its way), a frame, up again */
  static readonly THROW_TURNED: Steps = [[6, 1, 0], [4, 2, 0]]
  static readonly THROW_WALKING: Steps = [[10, 4, 0]]
  /** Speeding up after a throw turned about */
  static readonly SPEEDING: Steps[] = [[[1, 3, 0]], [[3, 3, 0], [1, 4, 0]], [[4, 4, 0]]]
  /** Struck down: its frames facing right (the original compares the frames' addresses); its tumble, each half
   * going its own way across */
  static readonly RIGHT_FRAMES = ['warrior-right-0', 'warrior-right-1', 'warrior-right-throw', 'warrior-turn-right']
  static readonly TUMBLE: Steps = [[1, 0, -3], [1, 0, -3], [4, 0, -2], [5, 0, -1], [6, 0, 0], [5, 0, 1], [4, 0, 2], [3, 0, 3], [1, 0, 4], [1, 0, 4], [1, 0, 5], [38, 0, 6]]

  /** The tumble a body or a half flies, across one way. */
  static tumble (dx: number): Steps {
    return Warrior.TUMBLE.map(([frames, , dy]) => [frames, dx, dy])
  }

  /** A way's sign across. */
  static sign (way: Way): number { return way === 'left' ? -1 : 1 }

  /** The other way. */
  static other (way: Way): Way { return way === 'left' ? 'right' : 'left' }

  /** Whether it faces right. */
  get facingRight (): boolean { return Warrior.RIGHT_FRAMES.some((f) => this.shows(f)) }

  life (): Turns { return this.walking('left') }

  die (): Turns { return this.dying() }

  /** Walking one way ($DF8A, $E0E8): the walk's two frames, WALK_STEPS steps each, then a look. */
  * walking (way: Way): Turns {
    for (;;) {
      yield * this.cycle(way)
      this.look(way)
    }
  }

  /** A cycle of the walk: the steps of its first frame, the second, its steps, the first again. */
  * cycle (way: Way, rise = 0): Turns {
    const dx = Warrior.STRIDE * Warrior.sign(way)
    for (let k = 0; k < Warrior.WALK_STEPS; k++) {
      this.c.x += dx
      this.c.y -= rise
      yield
    }
    this.show('warrior-' + way + '-1')
    for (let k = 0; k < Warrior.WALK_STEPS; k++) {
      this.c.x += dx
      this.c.y -= rise
      yield
    }
    this.show('warrior-' + way + '-0')
  }

  /** A look after a cycle ($E2FC walking left, $E338 right). */
  look (way: Way): void {
    const x = signed(this.c.x)
    const d = this.fromCamera
    if (way === 'left') {
      if (x >= Warrior.EAST || x <= Warrior.WEST) this.become(this.leaving())
      if (d <= Warrior.NEAR_LEFT) this.become(this.turning('left'))
      if (d >= Warrior.THROW_LEFT_FROM && !this.slot(Warrior.DART_SLOT).used) this.become(this.throwingWalking('left'))
    } else {
      if (x >= Warrior.EAST) this.become(this.climbing())
      if (d >= Warrior.FAR_RIGHT) this.become(this.turning('right'))
      if (d <= Warrior.NEAR_RIGHT && !this.slot(Warrior.DART_SLOT).used) this.become(this.throwingWalking('right'))
    }
  }

  /** Off to the west ($DFDA): OFF_CYCLES cycles walking left, then gone. */
  * leaving (): Turns {
    this.c.countB = Warrior.OFF_CYCLES
    do {
      yield * this.cycle('left')
    } while (--this.c.countB !== 0)
    this.vanish()
  }

  /** Off up and away to the east ($E138, $E188): gone with the camera OFF_BELOW lines or more below it. */
  * climbing (): Turns {
    for (;;) {
      yield * this.cycle('right', Warrior.CLIMB)
      if (signed(this.camera.y - this.c.y) >= Warrior.OFF_BELOW) this.become(this.gone())
    }
  }

  /** Slowing, turning about and throwing the other way ($E02C and $E19C, $DECE and $E24C), then speeding up
   * ($E0AC, $DF4E) and walking on. */
  * turning (way: Way): Turns {
    const s = Warrior.sign(way)
    const other = Warrior.other(way)
    const o = -s
    const times = (steps: Steps, sign: number): Steps => steps.map(([frames, dx, dy]) => [frames, dx * sign, dy])
    yield * this.flight(times(Warrior.SLOWING[0], s))
    this.show('warrior-' + way + '-1')
    yield * this.flight(times(Warrior.SLOWING[1], s))
    this.show('warrior-' + way + '-0')
    yield * this.flight(times(Warrior.SLOWING[2], s))
    this.show('warrior-' + way + '-1')
    yield * this.flight(times(Warrior.SLOWING[3], s))
    this.c.x += Warrior.TURN_SHIFT
    this.show('warrior-turn-' + way)
    yield * this.hold(Warrior.TURN_HOLD)
    this.show('warrior-turn-' + other)
    yield * this.hold(Warrior.TURN_HOLD)
    this.show('warrior-' + other + '-1')
    this.c.x -= Warrior.TURN_SHIFT
    yield * this.throwing(other, times(Warrior.THROW_TURNED, o), 'warrior-' + other + '-1')
    yield * this.flight(times(Warrior.SPEEDING[0], o))
    this.show('warrior-' + other + '-0')
    yield * this.flight(times(Warrior.SPEEDING[1], o))
    this.show('warrior-' + other + '-1')
    yield * this.flight(times(Warrior.SPEEDING[2], o))
    this.show('warrior-' + other + '-0')
    this.become(this.walking(other))
  }

  /** A throw as it walks ($E28A left, $E1DA right), then the walk again. */
  * throwingWalking (way: Way): Turns {
    const steps: Steps = Warrior.THROW_WALKING.map(([frames, dx, dy]) => [frames, dx * Warrior.sign(way), dy])
    yield * this.throwing(way, steps, 'warrior-' + way + '-0')
    this.become(this.walking(way))
  }

  /** A throw one way: the dart spawned, the throw's frame down a line, the steps, a frame, up again. */
  * throwing (way: Way, steps: Steps, after: string): Turns {
    this.spawn(Warrior.DART_SLOT, 'dart-' + way)
    this.show('warrior-' + way + '-throw')
    this.c.y += 1
    yield * this.flight(steps)
    this.show(after)
    this.c.y -= 1
  }

  /** Struck down ($E388, $E36E, $E390, $E506): broken in two, one half spawned and flying off the way it faces, the
   * other (itself) the other way, in the same tumble; gone for good. */
  * dying (): Turns {
    this.world.sound(KaramoonKind.DEATH_SOUND)
    const right = this.facingRight
    this.show(right ? 'tumble-right' : 'tumble-left')
    this.spawn(Warrior.HALF_SLOT, right ? 'warrior-half-right' : 'warrior-half-left')
    this.c.flag = 1
    yield * this.flight(Warrior.tumble(right ? -1 : 1))
    this.kill()
  }
}
