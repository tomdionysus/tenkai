import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import { Giant } from './Giant.ts'

/**
 * A giant's keeper (groups 6 and 7, slot 2, $B586; unseen): it asks for the encounter's tune, and each frame, when
 * the giant has been struck, gives it its energy back; unless the giant is already staggering or the hero's punch is
 * at its full reach, it keeps the giant flashing, and with slot 0 free sends it staggering back from where it stands.
 */
export class Keeper extends CragsKind {
  static readonly TUNE = 3
  static readonly GIANT_SLOT = 3
  static readonly RESTORED = 120
  static readonly FLASH = 4
  /** Where the giant staggers from */
  static readonly STAGGER_Y = 16818
  static readonly FREE_SLOT = 0

  life (): Turns { return this.keeping() }

  /** Keeping ($B586, $B594): the tune, then the giant looked to each frame. */
  * keeping (): Turns {
    if (this.world.music !== Keeper.TUNE) {
      this.world.music = Keeper.TUNE
      this.world.tune(Keeper.TUNE)
    }
    this.keep()
    for (;;) {
      this.keep()
      yield
    }
  }

  /** The giant struck ($B5A8): whole again; staggering, or the punch at its full reach, let be; else flashing, and
   * with slot 0 free sent staggering. */
  keep (): void {
    const g = this.slot(Keeper.GIANT_SLOT)
    if (!g.flash) return
    g.energy = Keeper.RESTORED
    g.flash = 0
    const giant = g.kind instanceof Giant ? g.kind : null
    if (giant?.falling || this.hero.fullReach) return
    if (giant && !this.slot(Keeper.FREE_SLOT).used) {
      this.creatures.send(g, giant.fall())
      g.y = Keeper.STAGGER_Y
    }
    g.flash = Keeper.FLASH
  }
}
