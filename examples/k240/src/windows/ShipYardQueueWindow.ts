// The job of a construction yard or of the space dock, as the original shows it once ordered: the ship's plan with
// its equipment, BUILDING n SHIPS, NEXT SHIP in n days, TOTAL TIME, TOTAL ORE (both ores), COST (EACH) and (TOTAL),
// the HARDPOINTS; and on the strip below how the work goes: no weapons factory, the ore the yards need more of, the
// vehicle construction fund running low, or proceeding normally.

import type { IndexedSurface } from '../../../../index.ts'
import type { BuildingView, ShipJob } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import { ShipCatalogue } from '../ShipCatalogue.ts'
import { ShipPlan } from '../ShipPlan.ts'
import type { ShipValues } from '../ShipPlan.ts'
import type { WindowOptions, WithGui } from '../types.ts'

export class ShipYardQueueWindow extends GameWindow {
  declare ships: ShipCatalogue
  declare plan: ShipPlan
  declare building: BuildingView | null
  declare dock: boolean

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'shipYardQueue' })
    this.ships = new ShipCatalogue({ rules: gui.assets.rules })
    this.plan = new ShipPlan({ pictures: gui.pictures, ships: this.ships, ores: gui.assets.rules.ores, map: gui.art.upWindow })
    this.building = null
    this.dock = false
  }

  static get STRIP (): { frame: string, x: number, y: number, textX: number, oreX: number, textY: number } { return { frame: 'statusStrip', x: 0, y: 136, textX: 8, oreX: 109, textY: 143 } }
  static get FACTORY (): string { return 'WEAPONS FACTORY' }

  openWith ({ building = null, dock = false }: WindowOptions = {}): void {
    this.building = building
    this.dock = !!dock
    if (!this.job) return
    this.show()
  }

  /** The job shown: the yard's (fresh from the state) or the dock's. */
  get job (): ShipJob | null {
    const a = this.state.watching
    if (!a) return null
    if (this.dock) return a.colony ? a.colony.dockJob : null
    const building = this.building
    const b = building && a.buildings.find((x) => x.id === building.id)
    return b ? b.job : null
  }

  content (s: IndexedSurface): void {
    const st = ShipYardQueueWindow.STRIP
    this.gui.art.frame(s, st.frame, st.x, st.y, this.gui.frame)
    const job = this.job
    if (!job) return
    const fitted = (job.weapons || []).map((w) => this.ships.weapon(w))
    this.plan.draw(s, job.ship, fitted)
    // A job's ship is a kind of the catalogue
    const v = this.plan.values(job.ship, fitted, job.count)!
    const hardpoints: Record<string, number> = {}
    v.hardpointTexts.forEach((t, i) => { hardpoints['hardpoints[' + i + ']'] = t })
    this.gui.blocks.draw(s, 'shipYardQueue', Object.assign({
      'yard.name': v.text,
      'yard.count': job.count,
      'yard.nextShip': job.days,
      'yard.days': v.days * (job.count - 1) + job.days,
      'yard.oreAText': v.oreAText,
      'yard.oreA': v.oreAAmount * job.count,
      'yard.oreBText': v.oreBText,
      'yard.oreB': v.oreBAmount * job.count,
      'yard.equipment': v.each,
      'yard.total': v.total,
      'yard.hardpoints': v.hardpoints
    }, hardpoints))
    this.strip(v, job)
  }

  /** How the work goes, on the strip below. */
  strip (v: ShipValues, job: ShipJob): void {
    const st = ShipYardQueueWindow.STRIP
    // A job is shown over a watched colony
    const a = this.state.watching!
    const c = a.colony!
    const factory = a.buildings.some((b) => this.gui.buildingName(b.type) === ShipYardQueueWindow.FACTORY && !b.days)
    if (!factory) {
      this.write(this.text(155), st.textX, st.textY, { colour: 7 })
      return
    }
    const ores = this.gui.assets.rules.ores
    const short = ([[v.oreA, v.oreAAmount], [v.oreB, v.oreBAmount]] as [string, number][]).find(([ore, n]) => ores[ore] && n * job.count >= c.stores[ores[ore].index])
    if (short) {
      this.write(this.text(168), st.textX, st.textY, { colour: 7 })
      this.write(this.text(ShipPlan.ORE_TEXT + ores[short[0]].index), st.oreX, st.textY, { colour: 7 })
      return
    }
    if (v.total >= this.state.corporation.funds.VEHICLES) this.write(this.text(169), st.textX, st.textY, { colour: 7 })
    else this.write(this.text(170), st.textX, st.textY, { colour: 11 })
  }
}
