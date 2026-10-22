import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import { Gate } from './Gate.ts'

/**
 * The gate's guard and its bar (group 2's second and third, slots 8 and 9, both $BDF4, told apart by their slots):
 * they watch with the gate for the camera; the guards out, the guard marches a pixel every STEP_FRAMES frames
 * beside the gate, waiting with it, its energy given back while it is short of WEAK_FROM, and the bar goes along
 * through its three frames; spawned with the guards already out, they stand. Struck down at last, the guard sets
 * the gate's end: itself and the gate removed once the camera is back at GONE_AT, the bar gone for good, the gate
 * struck, the flag and the wall cleared and the bridge's pair let back; and its spirit rises.
 */
export class Guard extends CragsKind {
  /** The march: STEPS steps, each STEP_FRAMES frames; the bar, held, looks again every BAR_HOLD frames, and
   * steps BAR_STEPS a frame, BAR_CYCLES cycles of its frames */
  static readonly STEPS = 342
  static readonly STEP_FRAMES = 4
  static readonly BAR_HOLD = 3
  static readonly BAR_STEPS = 3
  static readonly BAR_CYCLES = 38
  /** The bar's frames after each of a cycle's steps (the last step is to the points' frame, shown for no frame, and
   * back to its first) */
  static readonly BAR_FRAMES = ['bar-1', 'bar-2', 'bar-0']
  /** The guard's flash shown by the bar too; its energy ENERGY again when down to it, or 1 past WEAK_FROM */
  static readonly FLASH = 4
  static readonly ENERGY = 80
  static readonly WEAK_FROM = 14338
  /** Struck down: removed with the gate at GONE_AT, and its spirit from STRUCK_UP higher */
  static readonly GONE_AT = 13842
  static readonly STRUCK_UP = 12

  /** Whether it is the bar. */
  get bar (): boolean { return this.slotNumber === CragsKind.BAR_SLOT }

  /** Shut in ($BDF4): a look each frame. */
  * life (): Turns {
    for (;;) {
      yield
      this.watch()
    }
  }

  /** The look ($BE5A): with the camera at the gate's OPENS_AT and not below, the guards come out. */
  watch (): void {
    if (this.camera.x !== Gate.OPENS_AT || signed(this.camera.y) > Gate.OPENS_BELOW) return
    this.guardsComeOut()
  }

  comeOut (): Turns { return this.bar ? this.barring() : this.marching() }

  placedOut (): Turns { return this.bar ? this.idle() : this.standing() }

  die (): Turns | null { return this.bar ? null : this.dying() }

  /** Standing out ($BE04): its flash shared and its energy kept each frame. */
  * standing (): Turns {
    for (;;) {
      yield
      this.keep()
    }
  }

  /** Each frame out ($BFF2): its flash shown by the bar too; down to ENERGY, that again, or 1 past WEAK_FROM. */
  keep (): void {
    if (this.c.flash === Guard.FLASH) this.slot(CragsKind.BAR_SLOT).flash = Guard.FLASH
    if (this.c.energy > Guard.ENERGY) return
    this.c.energy = signed(this.c.x) >= Guard.WEAK_FROM ? 1 : Guard.ENERGY
  }

  /** Whether the gate is holding still for them ($C072). */
  get gateHolds (): boolean {
    const g = this.slot(CragsKind.GATE_SLOT).kind
    return g instanceof CragsKind && g.holding
  }

  /** Marching ($BFBE): STEP_FRAMES frames a step, kept each, held with the gate, then a pixel on; then standing. */
  * marching (): Turns {
    this.c.countA = Guard.STEPS
    do {
      for (let n = 0; n < Guard.STEP_FRAMES; n++) {
        yield
        this.keep()
      }
      while (this.gateHolds) {
        yield
        this.keep()
      }
      this.c.x += 1
    } while (--this.c.countA !== 0)
    yield * this.standing()
  }

  /** The bar along ($C01E): BAR_CYCLES cycles of its frames, each BAR_STEPS steps of STEP_FRAMES frames, held with
   * the gate BAR_HOLD frames at a time. */
  * barring (): Turns {
    this.c.countA = Guard.BAR_CYCLES
    do {
      this.c.countB = Guard.BAR_STEPS
      do {
        for (let s = 0; s < Guard.BAR_STEPS; s++) {
          for (let n = 0; n < Guard.STEP_FRAMES; n++) yield
          while (this.gateHolds) for (let n = 0; n < Guard.BAR_HOLD; n++) yield
          this.c.x += 1
        }
        this.show(Guard.BAR_FRAMES[Guard.BAR_STEPS - this.c.countB])
      } while (--this.c.countB !== 0)
    } while (--this.c.countA !== 0)
    yield * this.idle()
  }

  /** Struck down ($C082, $C096): the gate's end set, and its spirit rising from a little higher; gone for good. */
  * dying (): Turns {
    for (const c of [this.c, this.slot(CragsKind.GATE_SLOT)]) c.removal(0, Guard.GONE_AT, 0, c.remove[0].y[1])
    this.sendTo(CragsKind.BAR_SLOT, (k) => k.dead())
    const gate = this.slot(CragsKind.GATE_SLOT)
    if (gate.used && gate.kind) this.creatures.send(gate, gate.kind.die())
    this.world.flags.guardsOut = 0
    this.world.clearWall('left')
    this.killFlag(CragsKind.BRIDGE_KILL, false)
    this.show('spirit-0')
    this.c.y -= Guard.STRUCK_UP
    yield * this.passing()
    this.kill()
  }
}
