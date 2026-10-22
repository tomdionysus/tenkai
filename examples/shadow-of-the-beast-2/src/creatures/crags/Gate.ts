import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The gate across the crags' way (group 2's first, slot 7, $BDF0): it stands shut, keeping the bridge's pair away,
 * until the camera comes to OPENS_AT; then its guards come out and it slides open a pixel every STEP_FRAMES frames
 * for STEPS steps, waiting whenever the camera is far behind it, the camera's left wall following it and flames
 * spawned along the way. Spawned with the guards already out it stands open, with the guard and the bar at their
 * places. When its guard falls it goes up in four puffs of smoke and leaves a bonus that grows, blinks and shrinks.
 */
export class Gate extends CragsKind {
  /** The camera's x and the y it opens at and below */
  static readonly OPENS_AT = 13906
  static readonly OPENS_BELOW = 16592
  /** Where the gate, its guard and its bar stand once open (slots 7, 8, 9) */
  static readonly OPEN_X = [14416, 14384, 14352]
  /** The left wall when open: its x, for the camera's y up to WALL_TO; while opening, it follows WALL_BEHIND behind */
  static readonly WALL_X = 14072
  static readonly WALL_TO = 16624
  static readonly WALL_BEHIND = 344
  /** The opening: STEPS steps, each STEP_FRAMES frames and held while the camera is FAR or more behind */
  static readonly STEPS = 342
  static readonly STEP_FRAMES = 4
  static readonly FAR = 344
  /** The flames: one into FLAME_SLOT when free, else one into FLAME_SLOT_2 when free and the first is FLAME_NEAR or
   * more on from the gate */
  static readonly FLAME_SLOT = 11
  static readonly FLAME_SLOT_2 = 10
  static readonly FLAME_NEAR = 20
  /** Struck ($C0C8): its smokes' slots; the bonus over and up by RISE, BONUS_WAIT frames, scored and down by DOWN;
   * growing and shrinking: each frame with the lines it moves by, BONUS_STEP frames apart; grown, it holds, then
   * blinks BLINKS times out of sight and back, BLINK frames each, then AFTER_BLINKS more */
  static readonly SMOKE_SLOTS = [0, 1, 2, 3]
  static readonly RISE: [number, number] = [16, -1978]
  static readonly BONUS_WAIT = 20
  static readonly SCORE = 512
  static readonly DOWN = 2000
  static readonly BONUS_STEP = 3
  static readonly GROWING: Array<[number, number]> = [[1, -2], [2, -2], [3, -1], [4, 1], [5, -1], [6, -2], [7, 0], [8, 1], [9, 2]]
  static readonly SHRINKING: Array<[number, number]> = [[8, -2], [7, -1], [6, 0], [5, 2], [4, 1], [3, -1], [2, 1], [1, 2], [0, 2]]
  static readonly HOLD = 12
  static readonly BLINKS = 8
  static readonly BLINK = 3
  static readonly AFTER_BLINKS = 9

  /** Holding still, far from the camera, while opening */
  declare held: boolean

  constructor (...args: ConstructorParameters<typeof CragsKind>) {
    super(...args)
    this.held = false
  }

  get holding (): boolean { return this.held }

  /** Shut ($BDF0, $BDF4): placed, then a look each frame. */
  * life (): Turns {
    this.start()
    for (;;) {
      yield
      this.watch()
    }
  }

  /** Placed ($BE14): with the guards not out, the bridge's pair kept away; else open, the three at their places,
   * the wall, the guard and the bar standing. */
  start (): void {
    if (!this.world.flags.guardsOut) {
      this.killFlag(CragsKind.BRIDGE_KILL, true)
      return
    }
    const slots = [CragsKind.GATE_SLOT, CragsKind.GUARD_SLOT, CragsKind.BAR_SLOT]
    slots.forEach((slot, n) => { this.slot(slot).x = Gate.OPEN_X[n] })
    this.world.setWall('left', Gate.WALL_X, 0, Gate.WALL_TO)
    for (const n of slots.slice(1)) this.sendTo(n, (k) => k.placedOut())
    this.become(this.idle())
  }

  /** The look ($BE5A): with the camera at OPENS_AT and not below OPENS_BELOW, the guards come out. */
  watch (): void {
    if (this.camera.x !== Gate.OPENS_AT || signed(this.camera.y) > Gate.OPENS_BELOW) return
    this.guardsComeOut()
  }

  comeOut (): Turns { return this.opening() }

  die (): Turns { return this.dying() }

  /** Opening ($BE86): each step STEP_FRAMES frames, the last held while the camera is far behind, then a pixel on,
   * the wall behind and a flame; open, it stands. */
  * opening (): Turns {
    this.c.countA = Gate.STEPS
    do {
      this.held = false
      for (let n = 1; n < Gate.STEP_FRAMES; n++) yield
      this.held = true
      yield
      while (this.fromCamera >= Gate.FAR) yield
      this.c.x += 1
      this.flames()
    } while (--this.c.countA !== 0)
    this.held = false
    yield * this.idle()
  }

  /** The wall behind it ($BEBA), and a flame where a slot is free for one. */
  flames (): void {
    this.world.setWall('left', (this.c.x - Gate.WALL_BEHIND) & ~1, 0, Gate.WALL_TO)
    const first = this.slot(Gate.FLAME_SLOT)
    if (!first.used) {
      this.spawn(Gate.FLAME_SLOT, 'flame')
      return
    }
    if (this.slot(Gate.FLAME_SLOT_2).used || signed(first.x - this.c.x) >= Gate.FLAME_NEAR) return
    this.spawn(Gate.FLAME_SLOT_2, 'flame')
  }

  /** Struck, as its guard falls ($C0C8): its smokes, and itself the bonus. */
  * dying (): Turns {
    this.held = false
    Gate.SMOKE_SLOTS.forEach((slot, n) => this.spawn(slot, 'gate-smoke-' + n))
    this.show('bonus-0')
    this.c.damage = 0
    this.c.x += Gate.RISE[0]
    this.c.y += Gate.RISE[1]
    this.c.flag = 1
    yield * this.waitB(Gate.BONUS_WAIT)
    this.world.score(Gate.SCORE)
    this.c.y += Gate.DOWN
    for (const [frame, move] of Gate.GROWING) {
      yield * this.waitB(Gate.BONUS_STEP)
      this.show('bonus-' + frame)
      this.c.y += move
    }
    yield * this.waitB(Gate.HOLD)
    this.c.countA = Gate.BLINKS
    do {
      this.c.y -= Gate.DOWN
      yield * this.waitB(Gate.BLINK)
      this.c.y += Gate.DOWN
      yield * this.waitB(Gate.BLINK)
    } while (--this.c.countA !== 0)
    yield * this.waitB(Gate.AFTER_BLINKS)
    for (const [frame, move] of Gate.SHRINKING) {
      this.show('bonus-' + frame)
      this.c.y += move
      yield * this.waitB(Gate.BONUS_STEP)
    }
    this.kill()
  }
}
