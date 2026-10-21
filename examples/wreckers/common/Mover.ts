// The characters' movement, as the original's movement routine does it, a logic tick at a time: Tenkai's Motion with the
// original's table and rules. Kept apart from drawing and input, so it can be checked tick for tick against the
// original (tools/movecheck.ts).
//
// The original's table has 12 commands to an animation, and higher commands run into the next animation's row
// (the dying and splat scripts are animation 8 with commands 14 to 17); an entry is a script number, with bit 7
// to run it backwards. A missing entry reads as 0, script 0, as the original's would. Aliens rise and sink on
// the spot (spores coming down, sprouting through the hull) without the walls' say.

import Motion from '../../../lib/Motion.ts'
import type { MotionBody, MotionSnapshot, MotionWorld } from '../../../lib/Motion.ts'
import type { MoveScript, MoveScripts } from './types.ts'

/** A body that moves by the original's scripts: an alien's rises and sinks on the spot. */
export type MoverBody = MotionBody & { alien?: boolean }

/** The movement's state as plain data, with the firing flag and its cooldown. */
export interface MoverSnapshot extends MotionSnapshot {
  canFire: boolean
  cooldown: number
}

export class Mover extends Motion {
  declare script: MoveScript | null
  declare table: number[][]
  declare canFire: boolean
  declare cooldown: number

  /**
   * @param scripts The exported scripts: { table, scripts }
   * @param world
   * @param body The world body that moves
   */
  constructor (scripts: MoveScripts, world: MotionWorld, body: MoverBody) {
    const table = scripts.table
    super({
      scripts: scripts.scripts,
      lookup: (anim: number, command: number) => {
        const n = anim * 12 + command
        const entry = (table[Math.floor(n / 12)] || [])[n % 12]
        return { script: entry & 0x7f, reverse: !!(entry & 0x80) }
      },
      world,
      body,
      frame: 9,
      free: (b, s) => !!(b as MoverBody).alien && !s[0] && !s[1]
    })
    this.table = table
    this.canFire = false
    this.cooldown = 0
  }

  /** Which way the character faces: 0 to 3 for +X, +Y, -X, -Y (its animation, while standing or walking). */
  get facing (): number {
    return this.anim & 3
  }

  snapshot (): MoverSnapshot {
    return Object.assign(super.snapshot(), { canFire: this.canFire, cooldown: this.cooldown })
  }

  tick (): void {
    super.tick()
    if (!this.script) return
    // Script events: standing scripts (event 1) try to fire every tick, walking scripts ($71-$74) after each
    // step taken
    const event = this.script.flags & 0xf0
    this.canFire = event === 0x10 || (event === 0x70 && !this.blocked)
    if (this.cooldown > 0) this.cooldown--
  }
}
