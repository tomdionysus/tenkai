// The spy map (the original's mode 5, the reports menu's 30): the belt map asking <<< SELECT A SPY SATELLITE >>>.
// An asteroid with a spy satellite over it opens the intelligence reports on it; any other gives NO SPY SATELLITE
// ORBITTING THAT ASTEROID! on the message line, back on the asteroid view. It draws nothing itself: the belt map
// (the Gui's picker) shows the map and takes the click.

import { FullScreen } from '../FullScreen.ts'
import type { WithGui } from '../types.ts'

export class SpyMapScreen extends FullScreen {
  constructor ({ gui }: WithGui) {
    super({ gui, holds: false })
  }

  open (): void {
    this.gui.pick(501, (slot) => this.picked(slot))
  }

  /** The asteroid clicked: the reports on it, or the refusal. */
  picked (slot: number): void {
    // Picked on the belt map, in a mission
    const state = this.state!
    const a = [...(state.asteroids || []), ...(state.colonies || [])].find((x) => x.slot === slot && x.spySatellites)
    const intelligence = this.gui.full && this.gui.full.intelligence
    if (a && intelligence) intelligence.openOn(slot)
    else this.gui.say(502)
  }
}
