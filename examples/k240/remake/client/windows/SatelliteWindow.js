// SATELLITE CONSTRUCTION, opened by a click on a satellite silo: how many spy satellites there are and how many are
// being built, and the target. 49 orders one more (at most 30), 41 clears the orders, 4 picks the target on the belt
// map (this window again after), 50 launches one at the target and closes. While any are ordered the strip below says
// why none is being built, or that all is well.

import { GameWindow } from '../GameWindow.js'

export class SatelliteWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'satelliteConstruction' })
    this.building = null
  }

  /** Where the strip line sits. */
  static get STRIP () {
    return { frameY: 120, x: 8, y: 127 }
  }

  /** What shows with no target (the program's own string, not among the texts). */
  static get NONE () {
    return '--- NONE ---'
  }

  get colony () {
    const a = this.state.watching
    return a && a.colony ? a.colony : null
  }

  openWith ({ building = null } = {}) {
    if (building) this.building = building
    this.show()
  }

  acts () {
    const act = (what, extra = {}) => {
      const a = this.state.watching
      if (a) this.session.act(Object.assign({ type: 'satellite', slot: a.slot, do: what }, extra))
    }
    return {
      49: () => act('order'),
      41: () => act('clear'),
      50: () => {
        const c = this.colony
        if (!c || c.satelliteTarget === null || c.satelliteTarget === undefined || !c.satellites) return
        act('launch')
        this.close()
      },
      4: () => {
        const slot = this.state.watching.slot
        this.close()
        this.gui.pick(103, (target) => {
          this.session.act({ type: 'satellite', slot, do: 'target', target })
          this.gui.windows.open('satelliteConstruction', { building: this.building })
        })
      }
    }
  }

  /** Completed buildings of a kind on the asteroid. */
  built (name) {
    const kind = this.gui.assets.rules.buildings[name]
    return (this.state.watching.buildings || []).filter((b) => b.type === kind.id && !b.days).length
  }

  targetName () {
    const t = this.colony.satelliteTarget
    const a = (this.state.asteroids || []).find((x) => x.slot === t)
    return a ? a.name : SatelliteWindow.NONE
  }

  content (s) {
    const c = this.colony
    if (!c) return
    const strip = SatelliteWindow.STRIP
    this.gui.art.frame(s, 'statusStrip', 0, strip.frameY, this.gui.frame)
    this.gui.blocks.draw(s, 'satelliteConstruction', {
      param1: this.targetName(),
      param3: c.satellites,
      param4: c.satellitesOrdered
    })
    if (!c.satellitesOrdered) return
    const rules = this.gui.assets.rules.satellites
    let text = 155
    let colour = 7
    if (this.built(rules.needs)) {
      const ore = this.gui.assets.rules.ores[rules.ore].index
      if (c.stores[ore] < rules.oreAmount) text = 477
      else if (this.state.corporation.funds[rules.fund] < rules.cost) text = 478
      else {
        text = 170
        colour = 11
      }
    }
    this.write(this.text(text), strip.x, strip.y, { colour })
  }
}
