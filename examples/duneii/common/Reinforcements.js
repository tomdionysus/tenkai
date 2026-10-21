// The scenario's reinforcements, as the original's house loop brings them (OpenDUNE's GameLoop_House, every 600 game
// ticks a reinforcement tick): each counts down its time (the scenario's, times 6, plus 1, in those ticks) and then
// arrives: on a map edge (north, east, south, west) at a random place along it, just inside the playable area; or,
// for the air, the view, the enemy's base or its own, brought by a carryall from a random edge (Airlift's delivery)
// to a tile there (OpenDUNE's Map_FindLocationTile: anywhere, about the middle of the map, the first structure of
// another house, its house's first structure). The original reads a repeating reinforcement's '+' wrongly, so none
// repeats; nor here. A unit arrives with its house's default action (Guard for a person's, the computer's for its).

import { MapGrid } from './MapGrid.js'

export class Reinforcements {
  /**
   * @param {object} options
   * @param {object[]} options.list The scenario's reinforcements: { house, type, location, time }
   * @param {Catalogue} options.catalogue
   * @param {Airlift} options.airlift Brings units by carryall
   * @param {GameClock} options.clock
   */
  constructor ({ list = [], catalogue, airlift, clock }) {
    this.key = 'reinforcements'
    this.catalogue = catalogue
    this.airlift = airlift
    this.clock = clock
    this.waiting = list.map((r) => ({ house: r.house, type: r.type, location: r.location, timeLeft: r.time * 6 + 1 }))
    this.next = 0
  }

  // Game ticks between reinforcement ticks
  static get EVERY () { return 600 }
  // Locations
  static get AIR () { return 4 }
  static get VISIBLE () { return 5 }
  static get ENEMY_BASE () { return 6 }
  static get HOME_BASE () { return 7 }
  // Structures that are not a base (slabs, the wall)
  static get NOT_BASE () { return [0, 1, 14] }

  tick (battle) {
    for (const t of this.clock.ticks()) {
      if (this.next > t) continue
      this.next = t + Reinforcements.EVERY
      for (const r of this.waiting) {
        if (r.timeLeft === 0 || --r.timeLeft !== 0) continue
        if (!this.arrive(battle, r)) r.timeLeft = 1
      }
    }
  }

  /** A reinforcement arriving; whether it could (no room: it tries again at the next tick). */
  arrive (battle, r) {
    const house = battle.houses.get(r.house)
    if (!house) return true
    if (r.location < Reinforcements.AIR) {
      const tile = this.free(battle, this.airlift.edge(battle, r.location))
      if (tile < 0) return false
      const u = battle.units.create(battle, { type: r.type, house: r.house, tile, facing: battle.random.next(), action: this.action(battle, r) })
      if (u) u.byScenario = true
      return true
    }
    const to = this.place(battle, r)
    const from = this.airlift.edge(battle, battle.random.next() & 3)
    return this.airlift.deliver(battle, { type: r.type, house: r.house, action: this.action(battle, r), from, to })
  }

  /** The action a reinforcement arrives with: its house's default. */
  action (battle, r) {
    const info = this.catalogue.unit(r.type)
    return battle.houses.computerRules(r.house) ? info.actionAI : info.actionsPlayer[3]
  }

  /** Where a carried reinforcement is set down: anywhere, the view's middle, the enemy's base or its own. */
  place (battle, r) {
    const l = (battle.view && battle.view.limits) || { x: 0, y: 0, width: 64, height: 64 }
    switch (r.location) {
      case Reinforcements.AIR: return MapGrid.pack(l.x + battle.random.next() % l.width, l.y + battle.random.next() % l.height)
      case Reinforcements.VISIBLE: return MapGrid.pack(l.x + (l.width >> 1), l.y + (l.height >> 1))
      default: {
        const enemy = r.location === Reinforcements.ENEMY_BASE
        const base = battle.structures.all().find((s) => !Reinforcements.NOT_BASE.includes(s.type) && (enemy ? s.house !== r.house : s.house === r.house))
        if (base) return base.tile
        const unit = battle.units.all().find((u) => !u.inside && (enemy ? u.house !== r.house : u.house === r.house))
        return unit ? unit.tile : MapGrid.pack(l.x + (l.width >> 1), l.y + (l.height >> 1))
      }
    }
  }

  /** The tile nearest one where a unit can stand, with nothing on it (within a few tiles), or -1. */
  free (battle, near) {
    let best = -1
    let bestD = Infinity
    for (let y = MapGrid.y(near) - 3; y <= MapGrid.y(near) + 3; y++) {
      for (let x = MapGrid.x(near) - 3; x <= MapGrid.x(near) + 3; x++) {
        if (!MapGrid.inside(x, y)) continue
        const t = MapGrid.pack(x, y)
        if (!MapGrid.playable(t, battle.view && battle.view.limits)) continue
        if (battle.structures.at(t) || battle.units.at(t) || !battle.unitCanStand(t)) continue
        const d = MapGrid.distance(t, near)
        if (d < bestD) {
          bestD = d
          best = t
        }
      }
    }
    return best
  }

  snapshot () {
    return { waiting: this.waiting.map((r) => Object.assign({}, r)), next: this.next }
  }

  restore (s) {
    this.waiting = s.waiting.map((r) => Object.assign({}, r))
    this.next = s.next
  }
}
