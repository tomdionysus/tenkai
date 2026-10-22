import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/** One of the puffs: its wait, whether it is the behemoth's own big smoke, and whether it bursts twice. */
interface Puff {
  wait: number
  big: boolean
  twice?: boolean
}

/**
 * The puffs of smoke about the fallen behemoth (spawned by its death into slots 1 to 4, $D66A, $D6AC, $D6EE and
 * $D742; the scripts at $D696, $D6D8, $D71A and $D76E): each waits its frames above the screen, drops to the
 * behemoth and goes up in smoke, two of them in the behemoth's own big smoke; one bursts a second time, up and left
 * of its first.
 */
export class BehemothPuff extends KaramoonKind {
  static readonly PUFFS: Record<number, Puff> = {
    1: { wait: 12, big: true },
    2: { wait: 17, big: false },
    3: { wait: 5, big: false, twice: true },
    4: { wait: 7, big: true }
  }
  static readonly DROP = 3000
  static readonly SECOND_AT: [number, number] = [-36, -16]

  /** Which puff it is, by its slot. */
  get which (): Puff { return BehemothPuff.PUFFS[this.slotNumber] }

  * life (): Turns {
    const p = this.which
    this.c.flag = 1
    yield * this.waitB(p.wait)
    this.world.sound(KaramoonKind.SMOKE_SOUND)
    this.c.y += BehemothPuff.DROP
    yield * this.puff(p)
    if (p.twice) {
      this.c.x += BehemothPuff.SECOND_AT[0]
      this.c.y += BehemothPuff.SECOND_AT[1]
      this.show('smoke-0')
      this.world.sound(KaramoonKind.SMOKE_SOUND)
      yield * this.puff(p)
    }
    this.vanish()
  }

  /** Up in smoke: the behemoth's own ($D626), or the small one with its steps on counter B and plain frames between
   * ($D648). */
  * puff (p: Puff): Turns {
    if (p.big) {
      yield * this.bigSmoke()
      return
    }
    this.smokeStart()
    yield * this.smoking('countB', null)
  }
}
