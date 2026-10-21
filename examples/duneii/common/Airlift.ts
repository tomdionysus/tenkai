// The carryalls (the remake's, until UNIT.EMC's carryall is translated): a harvester, or a unit on its way to its
// repair facility, setting off for somewhere more than six tiles away (moving, retreating, hunting, harvesting or going
// home; not chasing what it attacks), or any unit sent somewhere it has no way to on the ground (stuck: not just
// something in the way), is carried there; and a unit on guard below half its hit points, when its house has a repair
// facility, is fetched by a free carryall and set down by the nearest one, to go in (UNIT.EMC's guard loop calling
// Unit_CallUnitByType) by a carryall of its house that has nothing to do. It waits where it is for it (Units holds
// it still); the carryall flies to it, slowing as it comes (UnitMover's air speed), lifts it (off the ground, out of
// sight: inside, as a unit in a structure), flies to where it was going and sets it down on the nearest tile it can
// stand on, and the unit goes on from there. A carryall with nothing to do flies
// to its house's nearest High-Tech Factory and lands in it (out of sight until it is wanted); with none, it waits
// where it is. A carryall lost with a unit aboard loses the unit too. A carryall may also bring a reinforcement in
// from the map's edge (deliver), and then goes away again off the map; a harvester so brought for a refinery goes
// straight in. A structure's script may call one (call: OpenDUNE's Unit_CallUnitByType for BUILD.EMC's
// FindUnitByType): a factory whose finished unit has no room to come out, or a refinery done with a harvester whose
// spice is far off. The house's carryall with nothing to do comes (with none, and no room at the structure, one is
// made at the map's corner), takes the unit out and sets it down: the harvester at its spice, a new unit as near the
// factory as there is room. A house with a refinery and no harvester at all is brought one (supply, each house tick:
// OpenDUNE's House_EnsureHarvesterAvailable), as is a refinery just placed.

import { MapGrid } from './MapGrid.ts'
import { Structure } from './Structure.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { House } from './House.ts'
import type { Unit } from './Unit.ts'
import type { UnitMover } from './UnitMover.ts'

/** A unit brought by a carryall: its type, house and action, the tiles it comes from and goes to, the structure it goes into (or 0). */
export interface Delivery {
  type: number
  house: number
  action: number
  from: number
  to: number
  into?: number
}

/** The options of an {@link Airlift}. */
export interface AirliftOptions {
  mover: UnitMover
  catalogue: Catalogue
}

export class Airlift {
  declare mover: UnitMover
  declare catalogue: Catalogue

  /**
   * @param options
   * @param options.mover
   * @param options.catalogue
   */
  constructor ({ mover, catalogue }: AirliftOptions) {
    this.mover = mover
    this.catalogue = catalogue
  }

  static get CARRYALL () { return 0 }
  static get HIGH_TECH () { return 5 }
  // Carried: the harvester's inside while it hangs under a carryall (no structure's id)
  static get CARRIED () { return -1 }
  // A harvester going further than this (in tiles) is carried
  static get FAR () { return 6 }
  // The actions a unit may be carried in, and a carryall's (its only one)
  static get MOVE () { return 1 }
  static get RETREAT () { return 2 }
  static get HARVEST () { return 5 }
  static get RETURN () { return 6 }
  static get HUNT () { return 11 }
  static get CARRIED_ACTIONS (): number[] { return [Airlift.MOVE, Airlift.RETREAT, Airlift.HARVEST, Airlift.RETURN, Airlift.HUNT] }
  // The movement types a carryall lifts: foot, tracked, harvester, wheeled
  static get LIFTED (): number[] { return [0, 1, 2, 3] }
  static get STOP () { return 7 }
  static get GUARD () { return 3 }
  // How far round the place it was going a carried harvester may be set down
  static get DROP_REACH () { return 6 }
  static get HARVESTER () { return 16 }
  static get REFINERY () { return 12 }
  static get REPAIR () { return 13 }
  // A unit below this share of its hit points (256ths) calls a carryall to its repair facility
  static get HURT () { return 128 }
  // DUNE.ENG's Harvester is heading to refinery.
  static get HEADING_TO_REFINERY () { return 50 }

  tick (battle: Battle): void {
    const carryalls = battle.units.all().filter((u) => u.type === Airlift.CARRYALL && u.hp > 0)
    for (const c of carryalls) this.work(battle, c)
    for (const h of battle.units.all()) {
      if (h.hp <= 0 || h.inside || h.carriedBy || !Airlift.LIFTED.includes(this.catalogue.unit(h.type).movementType)) continue
      if (!this.wants(battle, h)) continue
      const c = this.free(battle, carryalls, h)
      if (c) this.assign(battle, c, h)
    }
    // A unit on guard below half its hit points calls a carryall to take it to its house's repair facility
    for (const h of battle.units.all()) {
      if (h.hp <= 0 || h.inside || h.carriedBy || h.dock || h.action !== Airlift.GUARD) continue
      const info = this.catalogue.unit(h.type)
      if (!Airlift.LIFTED.includes(info.movementType) || Math.floor(h.hp * 256 / info.hitpoints) >= Airlift.HURT) continue
      const s = this.repairFacility(battle, h)
      if (!s) continue
      const c = this.free(battle, carryalls, h)
      if (!c) continue
      h.dock = s.id
      h.goal = s.tile
      this.assign(battle, c, h)
    }
    // A harvester whose carryall is gone (shot down) goes with it, or, not yet lifted, goes on by itself
    for (const h of battle.units.all()) {
      if (!h.carriedBy || battle.units.get(h.carriedBy)) continue
      if (h.inside === Airlift.CARRIED) h.hp = 0
      h.carriedBy = 0
    }
  }

  /**
   * Whether a unit wants a carryall: a harvester, or a unit on its way to a repair facility, setting off for somewhere
   * far; or any unit sent somewhere it has no way to on the ground (stuck).
   */
  wants (battle: Battle, h: Unit): boolean {
    if (!Airlift.CARRIED_ACTIONS.includes(h.action) || h.goal < 0 || h.tile === h.goal) return false
    if (this.stuck(h)) return true
    return this.carried(battle, h) && h.route.length > 0 && MapGrid.distance(h.tile, h.goal) > Airlift.FAR
  }

  /**
   * Whether a unit sent somewhere is stuck: no way there on the ground at all (UnitMover's noWay: not just something in
   * the way), and further than the next tile.
   */
  stuck (h: Unit): boolean {
    return !!h.noWay && MapGrid.distance(h.tile, h.goal) > 1
  }

  /**
   * The repair facility of a unit's house nearest it that lets it in (OpenDUNE's Script_Unit_Pickup picks the
   * closest), or null.
   */
  repairFacility (battle: Battle, h: Unit): Structure | null {
    let best: Structure | null = null
    let bestD = Infinity
    for (const s of battle.structures.all()) {
      if (s.type !== Airlift.REPAIR || s.house !== h.house || s.dying) continue
      // Only a unit the facility lets in (its enter filter: the vehicles)
      if (!((this.catalogue.structure(s.type).enterFilter >> h.type) & 1)) continue
      const d = MapGrid.distance(s.tile, h.tile)
      if (d < bestD) {
        bestD = d
        best = s
      }
    }
    return best
  }

  /** Whether a carryall takes a unit going far: only a harvester, or a unit on its way to a repair facility. */
  carried (battle: Battle, h: Unit): boolean {
    if (h.type === Airlift.HARVESTER) return true
    const s = h.dock ? battle.structures.get(h.dock) : null
    return !!s && s.type === Airlift.REPAIR
  }

  /**
   * A unit brought from the map's edge by a carryall of its house (a reinforcement: OpenDUNE's Unit_CreateWrapper and
   * the house loop's): the carryall made at `from` with the unit aboard, off to set it down at `to`, and then away
   * off the map where it came from. Whether it could be made.
   */
  deliver (battle: Battle, { type, house, action, from, to, into = 0 }: Delivery): boolean {
    const c = battle.units.create(battle, { type: Airlift.CARRYALL, house, tile: from, action: Airlift.STOP })
    if (!c) return false
    const u = battle.units.create(battle, { type, house, tile: from, action })
    if (!u) {
      battle.units.vanish(c)
      return false
    }
    battle.units.takeUp(battle, u, Airlift.CARRIED)
    u.carriedBy = c.id
    u.byScenario = true
    c.byScenario = true
    c.visitor = true
    c.exit = from
    c.carry = { unit: u.id, to, lifted: true, into }
    if (type === Airlift.HARVESTER) u.spice = 1
    this.mover.go(battle, c, to)
    return true
  }

  /** A random tile along a map edge (0 north, 1 east, 2 south, 3 west), just inside the playable area. */
  edge (battle: Battle, side: number): number {
    const l = (battle.view && battle.view.limits) || { x: 0, y: 0, width: 64, height: 64 }
    const along = (n: number): number => battle.random.next() % Math.max(1, n - 1)
    switch (side) {
      case 0: return MapGrid.pack(l.x + along(l.width), l.y)
      case 1: return MapGrid.pack(l.x + l.width - 1, l.y + along(l.height))
      case 2: return MapGrid.pack(l.x + along(l.width), l.y + l.height - 1)
      default: return MapGrid.pack(l.x, l.y + along(l.height))
    }
  }

  /** A harvester brought from a random edge to a refinery of its house, to go in. Whether it could be made. */
  harvester (battle: Battle, s: Structure): boolean {
    return this.deliver(battle, { type: Airlift.HARVESTER, house: s.house, action: Airlift.HARVEST, from: this.edge(battle, battle.random.next() & 3), to: s.tile, into: s.id })
  }

  /**
   * Each house tick, for a house: a harvester owed it (a refinery's that could not be made) brought; else, with no
   * harvester anywhere (out, inside a structure or carried) and a refinery, one brought to its first refinery, and
   * its player told.
   */
  supply (battle: Battle, h: House): void {
    const refinery = battle.structures.all().find((s) => s.house === h.number && s.type === Airlift.REFINERY && !s.dying)
    if (h.harvestersIncoming > 0) {
      if (refinery && this.harvester(battle, refinery)) h.harvestersIncoming--
      return
    }
    if (!refinery || battle.units.all().some((u) => u.house === h.number && u.type === Airlift.HARVESTER && u.hp > 0)) return
    if (!this.harvester(battle, refinery)) return
    if (h.player) battle.emit({ name: 'message', data: { text: battle.strings[Airlift.HEADING_TO_REFINERY] || '', importance: 0 }, to: { player: h.player } })
  }

  /**
   * A structure's call for a carryall to fetch its unit: the house's with nothing to do nearest it, or, with none and
   * `create`, one made at the map's corner. The carryall, or null.
   */
  call (battle: Battle, s: Structure, create: boolean): Unit | null {
    const carryalls = battle.units.all().filter((u) => u.type === Airlift.CARRYALL && u.hp > 0)
    let c = this.free(battle, carryalls, s)
    if (!c && create) {
      c = battle.units.create(battle, { type: Airlift.CARRYALL, house: s.house, tile: 0, facing: 96, action: Airlift.STOP })
      if (c) c.byScenario = true
    }
    if (!c) return null
    if (c.inside) battle.units.leave(battle, c, c.tile, c.facing)
    c.fetch = s.id
    this.mover.go(battle, c, s.tile)
    return c
  }

  /** A carryall called to a structure: there, it takes the unit out and carries it; nothing to take, it is free again. */
  fetching (battle: Battle, c: Unit): void {
    const s = battle.structures.get(c.fetch)
    const harvester = s && s.docked ? battle.units.get(s.docked) : null
    const ready = s && !s.dying && s.house === c.house && s.state === Structure.READY && (harvester || (s.linked && s.linked.kind === 'unit'))
    if (!ready) {
      c.fetch = 0
      return
    }
    if (!s.tiles.includes(c.tile)) {
      if (!c.route.length || !s.tiles.includes(c.goal)) this.mover.go(battle, c, s.tile)
      return
    }
    c.fetch = 0
    let u = harvester
    let to: number
    if (u) {
      s.docked = 0
      u.action = Airlift.HARVEST
      to = u.lastSpice >= 0 ? u.lastSpice : battle.spice.search(battle, s.tile, 10)
    } else {
      // With no harvester docked, it is ready with a unit made
      const type = s.linked!.type
      const info = this.catalogue.unit(type)
      u = battle.units.create(battle, { type, house: s.house, tile: c.tile, facing: c.facing, action: battle.houses.computerRules(s.house) ? info.actionAI : info.actionsPlayer[3] })
      if (!u) return
      s.linked = s.cargo && s.cargo.length ? { kind: 'unit', type: s.cargo.shift() as number } : null
      battle.emit({ name: 'delivered', data: { structure: s.id, unit: u.id, type }, to: battle.houses.get(s.house)!.player ? { player: battle.houses.get(s.house)!.player } : undefined })

      to = s.tile
    }
    if (!s.linked) battle.structures.setState(battle, s, Structure.IDLE)
    battle.units.takeUp(battle, u, Airlift.CARRIED)
    u.carriedBy = c.id
    c.carry = { unit: u.id, to: to >= 0 ? to : s.tile, lifted: true }
    this.mover.go(battle, c, c.carry.to)
  }

  /** The house's carryall with nothing to do nearest a unit, or null. */
  free (battle: Battle, carryalls: Unit[], h: { house: number, tile: number }): Unit | null {
    let best: Unit | null = null
    let bestD = Infinity
    for (const c of carryalls) {
      if (c.house !== h.house || c.carry || c.fetch || c.visitor || (c.action !== Airlift.STOP && c.action !== Airlift.GUARD)) continue
      const d = MapGrid.distance(c.tile, h.tile)
      if (d < bestD) {
        bestD = d
        best = c
      }
    }
    return best
  }

  /** A carryall sent for a unit (out of its factory first, if it has landed). */
  assign (battle: Battle, c: Unit, h: Unit): void {
    if (c.inside) battle.units.leave(battle, c, c.tile, c.facing)
    c.carry = { unit: h.id, to: h.goal, lifted: false }
    h.carriedBy = c.id
    this.mover.go(battle, c, h.tile)
  }

  /** A carryall's tick: fetching, carrying, or with nothing to do, home to its factory. */
  work (battle: Battle, c: Unit): void {
    if (c.fetch) return this.fetching(battle, c)
    const job = c.carry
    if (!job) return this.idle(battle, c)
    const h = battle.units.get(job.unit)
    if (!job.lifted) {
      // The unit gone, gone in somewhere (its refinery) or no longer wanting to be carried: nothing to fetch
      if (!h || h.hp <= 0 || h.inside || h.carriedBy !== c.id || !(this.wants(battle, h) || this.carried(battle, h))) {
        if (h && h.carriedBy === c.id) h.carriedBy = 0
        c.carry = null
        return
      }
      if (c.tile === h.tile) return this.lift(battle, c, h)
      if (!c.route.length || c.goal !== h.tile) this.mover.go(battle, c, h.tile)
      return
    }
    if (!h) {
      c.carry = null
      return
    }
    h.x = c.x
    h.y = c.y
    if (c.route.length) return
    if (c.tile !== job.to && c.goal !== job.to) return this.mover.go(battle, c, job.to)
    this.drop(battle, c, h, job.to, job.into)
  }

  /** The unit lifted: off the ground, its route forgotten, and the carryall off to where it was going. */
  lift (battle: Battle, c: Unit, h: Unit): void {
    // A carryall lifts only on its job
    const job = c.carry!
    battle.units.takeUp(battle, h, Airlift.CARRIED)
    job.lifted = true
    this.mover.go(battle, c, job.to)
  }

  /** The unit set down on the free tile nearest where it was going, and sent on there if it was ordered there. */
  drop (battle: Battle, c: Unit, h: Unit, to: number, into = 0): void {
    c.carry = null
    h.carriedBy = 0
    h.noWay = false
    // A harvester brought for a refinery goes in, when it is still there, its house's and empty
    const s = into ? battle.structures.get(into) : null
    if (s && !s.dying && s.house === h.house && !s.docked) {
      battle.units.enter(battle, h, s)
      s.docked = h.id
      battle.structures.setState(battle, s, Structure.READY)
      return
    }
    const tile = this.landing(battle, to)
    if (tile < 0) {
      // Nowhere to set it down near there: down where the carryall is, if it can be
      const here = this.landing(battle, c.tile)
      if (here < 0) return
      battle.units.leave(battle, h, here, h.facing)
    } else battle.units.leave(battle, h, tile, h.facing)
    // Ordered somewhere, it goes on there (harvesting, going home and hunting find their own way again)
    if ((h.action === Airlift.MOVE || h.action === Airlift.RETREAT) && h.tile !== to) this.mover.go(battle, h, to)
  }

  /** The tile nearest a place where a unit can be set down: ground it can stand on, with no structure or unit. */
  landing (battle: Battle, near: number): number {
    let best = -1
    let bestD = Infinity
    const x0 = MapGrid.x(near)
    const y0 = MapGrid.y(near)
    const r = Airlift.DROP_REACH
    for (let y = y0 - r; y <= y0 + r; y++) {
      for (let x = x0 - r; x <= x0 + r; x++) {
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

  /**
   * A carryall with nothing to do: home to its house's nearest High-Tech Factory and in (out of sight until it is
   * wanted); with none, it waits where it is. One in a factory that is gone comes out where it was.
   */
  idle (battle: Battle, c: Unit): void {
    // One that brought a reinforcement goes back off the map where it came from
    if (c.visitor) {
      if (c.tile === c.exit && !c.route.length) battle.units.vanish(c)
      else if (!c.route.length || c.goal !== c.exit) this.mover.go(battle, c, c.exit!)
      return
    }
    if (c.inside) {
      if (!battle.structures.get(c.inside)) battle.units.leave(battle, c, c.tile, c.facing)
      return
    }
    let home: Structure | null = null

    let bestD = Infinity
    for (const s of battle.structures.all()) {
      if (s.house !== c.house || s.type !== Airlift.HIGH_TECH || s.dying) continue
      const d = MapGrid.distance(s.tile, c.tile)
      if (d < bestD) {
        bestD = d
        home = s
      }
    }
    if (!home) return
    if (home.tiles.includes(c.tile)) {
      battle.units.enter(battle, c, home)
      return
    }
    if (!c.route.length || !home.tiles.includes(c.goal)) this.mover.go(battle, c, home.tile)
  }
}
