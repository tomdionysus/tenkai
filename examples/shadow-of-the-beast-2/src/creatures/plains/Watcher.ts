import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'
import { Thrower } from './Thrower.ts'

/**
 * The thrower's watcher (group 2, slots 0 and 2, $C114; unseen, 8 by 1): each frame it looks at the thrower in the
 * slot after its own. Hit with anything but the fist in hand, the thrower heals a point instead (up to MOST_ENERGY);
 * hit with the fist, up to THROWN_UP_TO, its flash stops and it is thrown back, unless it is being thrown already.
 */
export class Watcher extends PlainsKind {
  /** The fist, as the item in hand */
  static readonly FIST = 1
  static readonly MOST_ENERGY = 120
  /** Its x up to which the thrower is thrown back by the fist, and the height it is thrown back at */
  static readonly THROWN_UP_TO = 13056
  static readonly THROWN_HEIGHT = 16370

  life (): Turns { return this.watching() }

  * watching (): Turns {
    for (;;) {
      this.watch()
      yield
    }
  }

  /** A look at the thrower ($C11E). */
  watch (): void {
    const t = this.slot(this.slotNumber + 1)
    if (!t.flash) return
    if (this.hero.inHand !== Watcher.FIST) {
      if (t.energy < Watcher.MOST_ENERGY) t.energy = t.energy + 1
      return
    }
    if (signed(t.x) > Watcher.THROWN_UP_TO) return
    t.flash = 0
    if (this.shows('thrower-thrown', t)) return
    if (t.kind instanceof Thrower) this.creatures.send(t, t.kind.thrownBack())
    t.y = Watcher.THROWN_HEIGHT
  }
}
