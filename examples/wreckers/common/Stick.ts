// A player's command for one logic tick, as the station reads it: the four screen directions held and the fire
// button, `{ up, down, left, right, fire }`. The client makes one from its keys (GameKeys); the station never reads
// a keyboard.

import { Geometry } from './Geometry.ts'
import type { StickInput } from './types.ts'

// The officer's walking commands, as the original numbers them: 1 is +X, 2 is +Y, 3 is -X, 4 is -Y; 0 is none
const DIRECTIONS: Record<number, [number, number]> = { 1: [1, 0], 2: [0, 1], 3: [-1, 0], 4: [0, -1] }

export class Stick {
  /** Nothing held. */
  static none (): StickInput {
    return { up: false, down: false, left: false, right: false, fire: false }
  }

  /**
   * The walking command the directions ask for. One direction alone is always the same command, as the original's
   * joystick: up +X, right +Y, down -X, left -Y (on screen up-left, up-right, down-right, down-left). Two together
   * point along one of those screen diagonals, which picks it exactly.
   */
  static walk (c: StickInput): number {
    const sx = (c.right ? 1 : 0) - (c.left ? 1 : 0)
    const sy = (c.down ? 1 : 0) - (c.up ? 1 : 0)
    if (!sx && !sy) return 0
    if (!sx) return sy < 0 ? 1 : 3
    if (!sy) return sx > 0 ? 2 : 4
    const p = Geometry.projection
    const o = p.project(0, 0)
    let best = 0
    let bestScore = -Infinity
    for (const n of [1, 2, 3, 4]) {
      const v = p.project(DIRECTIONS[n][0], DIRECTIONS[n][1])
      const score = (v.x - o.x) * sx + (v.y - o.y) * sy
      if (score > bestScore) {
        bestScore = score
        best = n
      }
    }
    return best
  }

  /** The directions as the joystick's bits: 1 up, 2 down, 4 left, 8 right (the Battlepod's input). */
  static bits (c: StickInput): number {
    return (c.up ? 1 : 0) | (c.down ? 2 : 0) | (c.left ? 4 : 0) | (c.right ? 8 : 0)
  }

  /** The first direction held, in the order up, down, left, right, or null (steering a lift car). */
  static steer (c: StickInput): 'up' | 'down' | 'left' | 'right' | null {
    return c.up ? 'up' : c.down ? 'down' : c.left ? 'left' : c.right ? 'right' : null
  }
}
