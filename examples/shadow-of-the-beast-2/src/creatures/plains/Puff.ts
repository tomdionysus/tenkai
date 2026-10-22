import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/**
 * The thrower's puffs of smoke (spawned by its death into slots 4, 5 and 6, $C3C6, $C402 and $C436): each waits
 * below the screen its own while, rises, goes through the smoke's steps and is gone.
 */
export class Puff extends PlainsKind {
  /** The wait of each, by its slot */
  static readonly WAITS: Record<number, number> = { 4: 6, 5: 12, 6: 25 }

  life (): Turns { return this.puffing() }

  * puffing (): Turns {
    yield * this.waitB(Puff.WAITS[this.slotNumber])
    this.c.y -= PlainsKind.BELOW
    yield * this.burst()
    this.vanish()
  }
}
