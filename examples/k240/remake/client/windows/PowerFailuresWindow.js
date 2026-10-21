// POWER FAILURES: the buildings going without power on the watched asteroid. When the power ran out, the kinds past
// that place in the power order go without: they are listed from the last of the order back, those standing here, in
// two columns of twelve (at most 24). With no shortfall: THERE ARE NO POWER FAILURES / ALL BUILDINGS ARE FUNCTIONAL.
// The alarm sounds, again and again, while it is open on failures, and stops when it closes.

import { GameWindow } from '../GameWindow.js'

export class PowerFailuresWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'powerFailures' })
    this.order = gui.assets.rules.power.order
  }

  openWith () {
    const a = this.state.watching
    if (!a) return
    this.show()
  }

  closed () {
    this.gui.stopEffect(PowerFailuresWindow.ALARM)
  }

  static get ALARM () { return 5 }

  /** The names of the unpowered kinds standing on the asteroid, the last of the order first. */
  failures (a) {
    const rules = this.gui.assets.rules.buildings
    const out = []
    const shortfall = a.colony ? a.colony.shortfall : 0
    for (let i = this.order.length - 1, left = shortfall; i >= 0 && left > 0 && out.length < 24; i--, left--) {
      const name = this.order[i]
      const kind = rules[name]
      if (kind && a.buildings.some((b) => b.type === kind.id && !b.days)) out.push(name)
    }
    return out
  }

  content (s) {
    const a = this.state.watching
    if (!a) return
    const list = this.failures(a)
    if (a.colony && a.colony.shortfall) this.gui.keep(PowerFailuresWindow.ALARM)
    if (!a.colony || !a.colony.shortfall) {
      this.gui.blocks.draw(s, 'powerFailures')
      return
    }
    list.forEach((name, i) => {
      this.write(name, i < 12 ? 8 : 168, 40 + (i % 12) * 10, { colour: 12 })
    })
  }
}
