import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The behemoth in the ground east of the wood (group 3, slot 0, $D43C): to its own tune it rises out of the ground,
 * then breathes, and whenever the slot of its spit is free spits two things at the hero. Struck down (the place's
 * tune again) it goes up in smoke twice, four puffs about it and the bonus above.
 */
export class Behemoth extends KaramoonKind {
  /** Its tune, and the place's again at its death */
  static readonly TUNE = 3
  static readonly PLACE_TUNE = 4
  /** Rising: two lines, then RISE_CYCLES cycles of RISE_STEPS lines a frame */
  static readonly RISE_CYCLES = 6
  static readonly RISE_STEPS = 8
  /** Breathing: each frame held so many frames */
  static readonly BREATH = 8
  /** Its spit: the slots, the first looked at for free */
  static readonly SPIT: Array<[number, string]> = [[1, 'spit-low'], [2, 'spit-high']]
  /** Its death: the puffs and the bonus, and where its second smoke is from its first */
  static readonly PUFFS: Array<[number, string]> = [[1, 'behemoth-puff-0'], [2, 'behemoth-puff-1'], [3, 'behemoth-puff-2'], [4, 'behemoth-puff-3'], [5, 'behemoth-bonus']]
  static readonly SECOND_SMOKE_AT: [number, number] = [32, 32]

  die (): Turns { return this.dying() }

  /** A breath's end ($D4A6, $D4B4): with the first spit's slot free, both spat. */
  spit (): void {
    if (this.slot(Behemoth.SPIT[0][0]).used) return
    for (const [slot, spit] of Behemoth.SPIT) this.spawn(slot, spit)
  }

  * life (): Turns {
    this.world.tune(Behemoth.TUNE)
    this.c.y -= 1
    yield
    this.c.y -= 1
    yield
    this.c.countA = Behemoth.RISE_CYCLES
    do {
      yield * this.rising()
      this.show('behemoth-1')
      yield * this.rising()
      this.show('behemoth-0')
    } while (--this.c.countA !== 0)
    for (;;) {
      yield * this.waitB(Behemoth.BREATH)
      this.show('behemoth-1')
      yield * this.waitB(Behemoth.BREATH)
      this.show('behemoth-0')
      this.spit()
    }
  }

  * rising (): Turns {
    this.c.countB = Behemoth.RISE_STEPS
    do {
      this.c.y -= 1
      yield
    } while (--this.c.countB !== 0)
  }

  /** Struck down ($D5D4, $D618). */
  * dying (): Turns {
    this.world.tune(Behemoth.PLACE_TUNE)
    this.world.sound(KaramoonKind.SMOKE_SOUND)
    for (const [slot, puff] of Behemoth.PUFFS) this.spawn(slot, puff)
    this.c.mode = -1
    this.world.sound(KaramoonKind.SMOKE_SOUND)
    yield * this.bigSmoke()
    this.c.x += Behemoth.SECOND_SMOKE_AT[0]
    this.c.y += Behemoth.SECOND_SMOKE_AT[1]
    this.world.sound(KaramoonKind.SMOKE_SOUND)
    yield * this.bigSmoke()
    this.kill()
  }
}
