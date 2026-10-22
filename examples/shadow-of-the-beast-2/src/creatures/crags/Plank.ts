import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import { Pillar } from './Pillar.ts'

/**
 * A plank of the bridge (group 5, slots 1 and 3, $BBF8): it lies flat until the camera is exactly TIPS_AT from it,
 * then tips up through its frames, dropping the pillar of the slot before it, and lies tipped; with the camera at
 * the bridge's west end it falls flat again (both planks, and both pillars rise), and watches for the camera once
 * more.
 */
export class Plank extends CragsKind {
  static readonly TIPS_AT = 352
  /** Tipping ($BC1C): each frame with the move before it, TIP_HOLD frames each */
  static readonly TIPPING: Array<[number, number, string]> = [
    [-1, 1, 'plank-1'], [-1, 2, 'plank-2'], [-3, 1, 'plank-3'], [-2, 2, 'plank-4'], [1, 0, 'plank-5'], [-1, 0, 'plank-4']
  ]
  static readonly TIP_HOLD = 2
  /** The camera's x at which it falls flat again, after FLAT_WAIT frames ($BC98) */
  static readonly FLAT_AT = 13542
  static readonly FLAT_WAIT = 22
  static readonly FLATTENING: Array<[number, number, string]> = [
    [2, -2, 'plank-3'], [3, -1, 'plank-2'], [1, -2, 'plank-1'], [1, -1, 'plank-0'], [-1, 1, 'plank-1'], [1, -1, 'plank-0']
  ]
  /** The other plank's slot, and the pillars' */
  static readonly OTHER_PLANK = 3
  static readonly PILLARS = [0, 2]

  life (): Turns { return this.lying() }

  /** Lying flat ($BBF8): a look each frame. */
  * lying (): Turns {
    for (;;) {
      this.watch()
      yield
    }
  }

  /** The look ($BC02): with the camera TIPS_AT from it, the pillar before it drops and it tips. */
  watch (): void {
    if (this.fromCamera !== Plank.TIPS_AT) return
    this.sendTo(this.slotNumber - 1, (k) => k instanceof Pillar ? k.dropping() : null)
    this.become(this.tipping())
  }

  /** Tipping up ($BC1C), then lying tipped with a look each frame for the camera at FLAT_AT. */
  * tipping (): Turns {
    const last = Plank.TIPPING.length - 1
    for (const [n, [dx, dy, frame]] of Plank.TIPPING.entries()) {
      this.c.x += dx
      this.c.y += dy
      this.show(frame)
      if (n < last) for (let k = 0; k < Plank.TIP_HOLD; k++) yield
    }
    for (;;) {
      yield
      this.watchEnd()
    }
  }

  /** The look tipped ($BC78): with the camera at FLAT_AT both planks fall flat and both pillars rise. */
  watchEnd (): void {
    if (this.camera.x !== Plank.FLAT_AT) return
    if (this.slotNumber !== Plank.OTHER_PLANK) this.sendTo(Plank.OTHER_PLANK, (k) => k instanceof Plank ? k.flattening() : null)
    for (const n of Plank.PILLARS) this.sendTo(n, (k) => k instanceof Pillar ? k.rising() : null)
    this.become(this.flattening())
  }

  /** Falling flat again ($BC98) after a wait, then lying flat. */
  * flattening (): Turns {
    this.c.countB = 0
    yield * this.waitB(Plank.FLAT_WAIT)
    for (const [dx, dy, frame] of Plank.FLATTENING) {
      this.c.x += dx
      this.c.y += dy
      this.show(frame)
      for (let k = 0; k < Plank.TIP_HOLD; k++) yield
    }
    yield * this.lying()
  }
}
