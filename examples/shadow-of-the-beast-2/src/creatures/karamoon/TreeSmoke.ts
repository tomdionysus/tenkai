import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The puffs of smoke after the tree's own (spawned by its death into slots 5 and 6, $BD2A and $BD6A): each waits its
 * frames below the screen, then rises to the tree and goes up in smoke.
 */
export class TreeSmoke extends KaramoonKind {
  /** The frames each waits, by its slot */
  static readonly WAITS: Record<number, number> = { 5: 6, 6: 12 }
  static readonly RISE = 3000

  /** The frames it waits. */
  get wait (): number { return TreeSmoke.WAITS[this.slotNumber] }

  * life (): Turns {
    yield * this.waitB(this.wait)
    this.world.sound(KaramoonKind.SMOKE_SOUND)
    this.c.y -= TreeSmoke.RISE
    yield * this.smoking('countA', 'countB')
    this.vanish()
  }
}
