import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import type { Smoke } from './CragsKind.ts'

/** One of the puffs: its wait, whether it rises from below first, its two smokes with the move and the wait between. */
interface Puff {
  wait: number
  fromBelow: boolean
  first: Smoke
  move: [number, number]
  again: number | null
  second: Smoke
}

/**
 * The puffs of smoke about the struck gate (spawned by its death into slots 0 to 3, $C250, $C296, $C2E6 and $C336;
 * the scripts at $C27C, $C2C2, $C312 and $C362, told apart by their slots): each goes up in smoke twice, big or
 * small, moving between, the later ones after their waits and from below the screen.
 */
export class GateSmoke extends CragsKind {
  static readonly BELOW = 3000
  static readonly PUFFS: Record<number, Puff> = {
    0: { wait: 0, fromBelow: false, first: 'big-smoke', move: [17, 3013], again: 4, second: 'big-smoke' },
    1: { wait: 15, fromBelow: true, first: 'big-smoke', move: [-30, 2992], again: 8, second: 'big-smoke' },
    2: { wait: 8, fromBelow: true, first: 'smoke', move: [-40, 2996], again: 6, second: 'smoke' },
    3: { wait: 16, fromBelow: true, first: 'smoke', move: [18, 0], again: null, second: 'big-smoke' }
  }

  /** Which puff it is, by its slot. */
  get which (): Puff { return GateSmoke.PUFFS[this.slotNumber] }

  * life (): Turns {
    const p = this.which
    if (p.wait) yield * this.waitB(p.wait)
    if (p.fromBelow) this.c.y -= GateSmoke.BELOW
    yield * this.smoking(p.first, 'countA', 'countB')
    this.c.x += p.move[0]
    this.c.y += p.move[1]
    if (p.again !== null) {
      yield * this.waitB(p.again)
      this.c.y -= GateSmoke.BELOW
    }
    yield * this.smoking(p.second, 'countA', 'countB')
    this.vanish()
  }
}
