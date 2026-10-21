// A harvester's loop: out to the nearest spice, harvesting a tile until it is full or the tile is bare, then back
// into its house's refinery, whose script turns the load into credits and puts it out again. The rate is UNIT.EMC's.
// It remembers the tile it last took spice from, and looking for spice again (put out of the refinery, or its tile
// bare) goes first to the spice within 3 tiles of there (the remake's: the original looks round where it stands, so
// from the refinery); with none left there it forgets it and looks round where it is. With its house's storage full it
// waits beside the refinery until there is room (the remake's; the original refines on and the spice is lost).

import { MapGrid } from './MapGrid.ts'
import type { Battle } from './Battle.ts'
import type { House } from './House.ts'
import type { Spice } from './Spice.ts'
import type { Structure } from './Structure.ts'
import type { Unit } from './Unit.ts'
import type { UnitMover } from './UnitMover.ts'

/** The options of {@link Harvesting}. */
export interface HarvestingOptions {
  mover: UnitMover
  spice: Spice
}

export class Harvesting {
  declare mover: UnitMover
  declare spice: Spice

  /**
   * @param options
   * @param options.mover
   * @param options.spice
   */
  constructor ({ mover, spice }: HarvestingOptions) {
    this.mover = mover
    this.spice = spice
  }

  static get HARVEST () { return 5 }
  static get RETURN () { return 6 }

  // Game ticks between Harvests, and the radii spice is looked for in
  static get EVERY () { return 15 }
  static get SEARCH (): number[] { return [3, 20, 40, 60] }
  static get REFINERY () { return 12 }
  static get IDLE () { return 0 }
  static get BUSY () { return 1 }
  static get READY () { return 2 }
  // How near a refinery tile's centre a harvester goes in (reference/refinery: an eighth of a tile short of it)
  static get IN () { return 32 }

  /**
   * The harvesting loop as UNIT.EMC's (its Harvest every 15 game ticks: a Delay of 5 and one of 10): each Harvest
   * adds 0 or 1 to the load at random (OpenDUNE's Script_Unit_Harvest) and one time in 32 takes the tile's spice
   * down a step and looks for more (within 3 tiles, then 20, 40, 60); full, or with none to be found, home.
   */
  think (battle: Battle, unit: Unit): void {
    if (unit.action === Harvesting.RETURN || unit.spice >= 100) return this.goHome(battle, unit)
    const land = battle.landscape
    if (unit.route.length) return
    if (this.spice.has(land, unit.tile)) {
      unit.lastSpice = unit.tile
      const now = battle.clock.timer
      if ((unit.harvestNext || 0) > now) return
      unit.harvestNext = now + Harvesting.EVERY
      unit.spice = Math.min(100, unit.spice + (battle.random.next() & 1))
      if ((battle.random.next() & 0x1f) !== 0) return
      this.spice.take(land, unit.tile)
      if (this.spice.has(land, unit.tile)) return
    }
    const limits = battle.view && battle.view.limits
    // Back to where it last found spice, while there is more near it
    let next = unit.lastSpice >= 0 ? this.spice.nearest(land, unit.lastSpice, Harvesting.SEARCH[0], limits) : -1
    if (next < 0) unit.lastSpice = -1
    for (const radius of Harvesting.SEARCH) {
      if (next >= 0) break
      next = this.spice.nearest(land, unit.tile, radius, limits)
    }
    if (next < 0) {
      if (unit.spice > 0) unit.action = Harvesting.RETURN
      return
    }
    this.mover.go(battle, unit, next)
  }

  /**
   * Whether a harvester shows itself harvesting (the spray over it, "and harvesting" in its status): its action is
   * Harvest and the ground under it spice, as the original decides it each time it draws (OpenDUNE's viewport.c and
   * Unit_DisplayStatusText), wherever it is going.
   */
  shows (battle: Battle, unit: Unit): boolean {
    return unit.action === Harvesting.HARVEST && this.spice.has(battle.landscape, unit.tile)
  }

  /**
   * Back to the nearest refinery and onto it (any of its tiles: the nearest), then into it. A refinery calls one harvester at a time (OpenDUNE's
   * Object_Script_Variable4_Set: its busy state, the lights of an incoming harvester, while it is free); on the pad
   * the harvester goes in (Unit_EnterStructure: the refinery ready, refining), the next waiting beside it.
   */
  goHome (battle: Battle, unit: Unit): void {
    unit.action = Harvesting.RETURN
    const refinery = battle.structures.nearestOf(unit.house, Harvesting.REFINERY, unit.tile)
    if (!refinery) return
    // Storage full: it waits beside the refinery, and goes in once there is room
    const house = battle.houses.get(unit.house)
    if (Harvesting.full(house)) {
      if (refinery.incoming === unit.id) refinery.incoming = 0
      unit.dock = 0
      const beside = refinery.tiles.some((t) => MapGrid.distance(t, unit.tile) <= 1)
      if (beside) unit.route = []
      else if (!unit.route.length) this.mover.go(battle, unit, battle.structures.besideOf(battle, refinery, unit.tile))
      return
    }
    const free = !(refinery.docked && battle.units.get(refinery.docked))
    const other = refinery.incoming && refinery.incoming !== unit.id ? battle.units.get(refinery.incoming) : null
    if (!other || other.action !== Harvesting.RETURN) refinery.incoming = 0
    if (free && !refinery.incoming) {
      refinery.incoming = unit.id
      if (refinery.state === Harvesting.IDLE) battle.structures.setState(battle, refinery, Harvesting.BUSY)
    }
    const pad = this.dockTile(refinery, unit.tile)
    if (refinery.incoming !== unit.id || !free) {
      // Another harvester has the refinery: wait beside it
      unit.dock = 0
      const beside = refinery.tiles.some((t) => MapGrid.distance(t, unit.tile) <= 1)
      if (beside) unit.route = []
      else if (!unit.route.length) this.mover.go(battle, unit, battle.structures.besideOf(battle, refinery, unit.tile))
      return
    }
    unit.dock = refinery.id
    // Any of the refinery's tiles takes it in (the remake's: the whole refinery is its dock)
    const on = refinery.tiles.find((t) => {
      const c = MapGrid.centre(t)
      return Math.abs(unit.x - c.x) <= Harvesting.IN && Math.abs(unit.y - c.y) <= Harvesting.IN
    })
    if (on !== undefined) {
      battle.units.enter(battle, unit, refinery)
      unit.dock = 0
      refinery.docked = unit.id
      refinery.incoming = 0
      battle.structures.setState(battle, refinery, Harvesting.READY)
      return
    }
    if (!unit.route.length || unit.goal !== pad) this.mover.go(battle, unit, pad)
  }

  /** Whether a house holds all the credits it may (its capacity, HouseLoop's), so a load would be lost. */
  static full (house: House | null | undefined): boolean {
    return !!house && house.capacity !== undefined && house.credits >= house.capacity
  }

  /** The refinery's tile nearest a tile: the whole refinery is a dock, the harvester going in at the first it reaches. */
  dockTile (refinery: Structure, from: number): number {

    return refinery.tiles.reduce((a, b) => (MapGrid.distance(b, from) < MapGrid.distance(a, from) ? b : a))
  }
}
