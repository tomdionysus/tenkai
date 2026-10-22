import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The puffs of smoke a struck pillar goes up in (spawned by its death into slots 5 to 7, $BD3A, $BD70 and $BDB0;
 * the scripts at $BD66, $BD9C and $BDDC, told apart by their slots): the first at once, the others after their waits
 * and from below the screen, each with the smoke's sound.
 */
export class PillarSmoke extends CragsKind {
  /** Each puff's wait, by its slot; the later two come up from BELOW */
  static readonly WAITS: Record<number, number> = { 5: 0, 6: 6, 7: 12 }
  static readonly BELOW = 3000

  life (): Turns { return this.puffing() }

  * puffing (): Turns {
    const wait = PillarSmoke.WAITS[this.slotNumber]
    if (wait) yield * this.waitB(wait)
    this.world.sound(CragsKind.SMOKE_SOUND)
    if (wait) this.c.y -= PillarSmoke.BELOW
    yield * this.smoking('smoke', 'countA', 'countB')
    this.vanish()
  }
}
