import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/**
 * The puffs of smoke of Zelek's death (spawned into slots 2 to 6, $B62C, $B66C, $B6B2, $B6FC and $B746): each
 * waits its own while below the screen, then bursts where it is, and again a move or two away, and is gone.
 */
export class ZelekPuff extends PlainsKind {
  /** Each by its slot: its wait, then its bursts, each after a move (or none) */
  static readonly PUFFS: Record<number, { wait: number, bursts: Array<[number, number] | null> }> = {
    2: { wait: 6, bursts: [null, [60, 41]] },
    3: { wait: 12, bursts: [[27, 26], [76, 68]] },
    4: { wait: 25, bursts: [null, [37, 26], [-46, 18]] },
    5: { wait: 12, bursts: [null, [-20, -39], [12, 18]] },
    6: { wait: 8, bursts: [null, [-10, -12], [-30, 58]] }
  }

  life (): Turns { return this.puffing() }

  * puffing (): Turns {
    const p = ZelekPuff.PUFFS[this.slotNumber]
    yield * this.waitB(p.wait)
    for (const move of p.bursts) {
      if (move) {
        this.c.x += move[0]
        this.c.y += move[1]
      }
      yield * this.burstRisen()
    }
    this.vanish()
  }
}
