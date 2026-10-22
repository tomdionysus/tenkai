import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The link between the mount and its rider (groups 5 and 6, slot 0, $BE12; unseen, 8 by 1): each frame, a hit on
 * either flashes both and gives the other the one's energy, so the two share one life; with the camera at the
 * ground's end the whole group goes.
 */
export class Link extends KaramoonKind {
  static readonly MOUNT = 1
  static readonly RIDER = 2
  /** A hit's flash as it starts */
  static readonly FLASH = 4
  static readonly LAST_SLOT = 11

  /** A frame's look ($BE1C). */
  link (): void {
    if (this.atEnd) this.become(this.ending())
    const m = this.slot(Link.MOUNT)
    const r = this.slot(Link.RIDER)
    if (m.flash === Link.FLASH) {
      r.flash = Link.FLASH
      r.energy = m.energy
    } else if (r.flash === Link.FLASH) {
      m.flash = Link.FLASH
      m.energy = r.energy
    }
  }

  * life (): Turns {
    for (;;) {
      this.link()
      yield
    }
  }

  /** The group's end: every slot after its own emptied (the original counts one creature alive, itself, then none),
   * then gone. */
  * ending (): Turns {
    for (let n = Link.MOUNT; n <= Link.LAST_SLOT; n++) if (this.slot(n).used) this.creatures.vanish(this.slot(n))
    this.vanish()
  }
}
