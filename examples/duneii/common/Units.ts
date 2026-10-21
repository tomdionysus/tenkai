// Every unit in the battle, by id: an agent. Each tick every unit thinks (UnitBrain: what its action makes it do),
// looks at the way ahead and fires (UnitWeapons); every movement tick of the original's (each 2 game ticks the
// clock moves through) it moves (UnitMover); a tracked vehicle near the middle of a tile kills an enemy foot soldier
// there (OpenDUNE's Unit_Move: driven over, his remains left on the ground) or, on bare sand or dunes, leaves tracks;
// the dead are taken off. It also answers where units are.

import { Unit } from './Unit.ts'
import { UnitFlags } from './UnitFlags.ts'
import { MapGrid } from './MapGrid.ts'
import { UnitMover } from './UnitMover.ts'
import { TileMath } from './TileMath.ts'
import { GroundAnimations } from './GroundAnimations.ts'
import type { Battle } from './Battle.ts'
import type { Bullets } from './Bullets.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameClock } from './GameClock.ts'
import type { House } from './House.ts'
import type { Structure } from './Structure.ts'
import type { UnitBrain } from './UnitBrain.ts'
import type { UnitWeapons } from './UnitWeapons.ts'
import type { HouseInfo, UnitSnapshot } from './types.ts'

/** The options of {@link Units}. */
export interface UnitsOptions {
  catalogue: Catalogue
  mover: UnitMover
  brain: UnitBrain
  weapons: UnitWeapons
  clock: GameClock
  animations: GroundAnimations
}

/** A unit to be made: its type, house, tile, facing, hit points (its type's full ones when none) and action. */
export interface NewUnit {
  type: number
  house: number
  tile: number
  facing?: number
  hp?: number
  action?: number
}

export class Units {
  declare animations: GroundAnimations
  declare clock: GameClock
  declare nextMove: number
  declare key: 'units'
  declare catalogue: Catalogue
  declare mover: UnitMover
  declare brain: UnitBrain
  declare weapons: UnitWeapons
  declare byId: Map<number, Unit>
  declare next: number
  declare occupied: Map<number, Unit>
  /** The shots in flight (set by BattleBuilder): a Devastator destroyed goes up */
  declare bullets?: Bullets

  /**
   * @param options
   * @param options.catalogue
   * @param options.mover
   * @param options.brain
   * @param options.weapons
   * @param options.clock The original's game timer
   * @param options.animations Tracks and remains on the ground
   */
  constructor ({ catalogue, mover, brain, weapons, clock, animations }: UnitsOptions) {
    this.animations = animations
    this.clock = clock
    this.nextMove = 0
    this.key = 'units'
    this.catalogue = catalogue
    this.mover = mover
    this.brain = brain
    this.weapons = weapons
    this.byId = new Map()
    this.next = 1
    this.occupied = new Map()
  }

  /** A new unit of a type for a house on a tile (its centre). */
  create (battle: Battle, { type, house, tile, facing = 0, hp, action = 3 }: NewUnit): Unit {
    const info = this.catalogue.unit(type)
    const u = new Unit({ id: this.next++, type, house, x: ((tile & 63) << 8) | 128, y: ((tile >> 6) << 8) | 128, facing, hp: hp === undefined ? info.hitpoints : hp, action })
    this.byId.set(u.id, u)
    if (this.grounded(u)) this.occupied.set(u.tile, u)
    battle.landscape.reveal(house, u.tile, info.fogUncoverRadius)
    return u
  }

  /** Whether a house may have one more unit of a type (its limit; winged and slithering units are not counted). */
  canCreate (battle: Battle, house: House, type: number): boolean {
    const movement = this.catalogue.unit(type).movementType
    if (movement === 4 || movement === 5) return true
    const count = this.all().filter((u) => u.house === house.number).length
    return !house.maxUnits || count < house.maxUnits
  }

  get (id: number): Unit | undefined {
    return this.byId.get(id)
  }

  all (): Unit[] {
    return [...this.byId.values()]
  }

  /** A unit goes inside a structure (a harvester into its refinery): off the map until it leaves. */
  enter (battle: Battle, unit: Unit, structure: Structure): void {
    if (this.occupied.get(unit.tile) === unit) this.occupied.delete(unit.tile)
    unit.inside = structure.id
    unit.route = []
    unit.harvesting = false
  }

  /** A unit taken up off the ground (a harvester lifted by a carryall): out of sight, marked `inside` as given. */
  takeUp (battle: Battle, unit: Unit, inside: number): void {
    if (this.occupied.get(unit.tile) === unit) this.occupied.delete(unit.tile)
    unit.inside = inside
    unit.route = []
    unit.harvesting = false
  }

  /** A unit comes out of the structure it is in (or the carryall that holds it), on a tile, facing a way. */
  leave (battle: Battle, unit: Unit, tile: number, facing: number): void {
    unit.inside = 0
    unit.x = ((tile & 63) << 8) | 128
    unit.y = ((tile >> 6) << 8) | 128
    unit.facing = facing
    unit.speedTile = -1
    if (this.grounded(unit)) this.occupied.set(unit.tile, unit)
    // Set down (by a carryall, or out of a structure), it sees round it as it would arriving on the tile
    battle.landscape.reveal(unit.house, unit.tile, this.catalogue.unit(unit.type).fogUncoverRadius)
  }

  /**
   * A spice bloom on a tile burst (by a unit driving onto it, or an explosion): whatever stands there gone, the
   * tremor, spice five tiles round; whether there was one.
   */
  burst (battle: Battle, tile: number): boolean {
    if (!battle.spice.burst(battle.landscape, tile)) return false
    const there = this.occupied.get(tile)
    if (there) this.vanish(there)
    const c = TileMath.centre(tile)
    battle.emit({ name: 'explosion', data: { type: Units.BLOOM_TREMOR, x: c[0], y: c[1] } })
    return true
  }

  /**
   * Damage to a unit (OpenDUNE's Unit_Damage): its hit points down (not below 0); hurt below half, a squad of
   * infantry or troopers is down to one man (a soldier or a trooper, at his full hit points), who may retreat (a
   * random byte under his house's toughness) to its nearest structure; a vehicle smokes for a while. (A sandworm hurt
   * below half is Sandworms'.)
   */
  damage (battle: Battle, u: Unit, amount: number): void {
    if (u.hp <= 0) return
    u.hp = Math.max(0, u.hp - amount)
    if (u.hp === 0) return
    this.undeviate(battle, u, 0)
    const info = this.catalogue.unit(u.type)
    if (u.hp >= info.hitpoints / 2) return
    if (u.type === Units.INFANTRY || u.type === Units.TROOPERS) {
      u.type += 2
      u.hp = this.catalogue.unit(u.type).hitpoints
      const house: Partial<HouseInfo> = this.catalogue.houses[u.house] || {}
      if (battle.random.next() < (house.toughness || 0)) this.retreat(battle, u)
      return
    }
    if (Units.SMOKES.includes(info.movementType)) u.smoking = Units.SMOKE_TICKS
  }

  /**
   * A unit caught in the deviator's gas (OpenDUNE's Unit_Deviate): a normal unit not proof against it and not already
   * turned may be (a random byte under its house's toughness, an eighth less under the computer rules): it fights
   * for the deviator's house for a while (120, down a point every 60 game ticks, and by its house's toughness each
   * time it is hurt, 20 each time it fires), then goes back to its own.
   */
  deviate (battle: Battle, u: Unit, house: number): boolean {
    const info = this.catalogue.unit(u.type)
    if (!UnitFlags.has(info, 'isNormalUnit') || UnitFlags.has(info, 'isNotDeviatable') || u.deviated || u.house === house) return false
    let chance = (this.catalogue.houses[u.house] || {} as Partial<HouseInfo>).toughness || 0
    if (battle.houses.computerRules(u.house)) chance -= chance >> 3
    if (battle.random.next() >= chance) return false
    u.deviated = Units.DEVIATED
    u.ownHouse = u.house
    u.house = house
    this.afresh(battle, u)
    return true
  }

  /** A turned unit coming back to itself by an amount (0: its own house's toughness); back to its house at 0. */
  undeviate (battle: Battle, u: Unit, amount: number): void {
    if (!u.deviated) return
    if (!amount) amount = (this.catalogue.houses[u.ownHouse as number] || {} as Partial<HouseInfo>).toughness || 1
    if (u.deviated > amount) {
      u.deviated -= amount
      return
    }
    u.deviated = 0
    u.house = u.ownHouse as number
    u.ownHouse = undefined
    this.afresh(battle, u)
  }

  /** A unit changing sides: its house's default action, its target and its way forgotten. */
  afresh (battle: Battle, u: Unit): void {
    const info = this.catalogue.unit(u.type)
    u.action = battle.houses.computerRules(u.house) ? info.actionAI : info.actionsPlayer[3]
    u.target = null
    UnitMover.stop(u)
    for (const other of this.all()) if (other.target && other.target.unit === u.id && other.house === u.house) other.target = null
  }

  /** A unit retreating: back to its house's nearest structure. */
  retreat (battle: Battle, u: Unit): void {
    let home: Structure | null = null
    let best = Infinity
    for (const s of battle.structures.all()) {
      if (s.house !== u.house) continue
      const d = MapGrid.distance(s.tile, u.tile)
      if (d < best) {
        best = d
        home = s
      }
    }
    u.action = Units.RETREAT
    u.target = null
    if (home) this.mover.go(battle, u, battle.structures.besideOf(battle, home, u.tile))
  }

  /** Whether a unit is on the ground (holds its tile): all but those that fly. */
  grounded (unit: Unit): boolean {
    return this.catalogue.unit(unit.type).movementType !== Units.WINGED
  }

  /** The unit on the ground on a tile, if any (flying units hold no tile). */
  at (tile: number): Unit | undefined {
    return this.occupied.get(tile)
  }

  remove (battle: Battle, unit: Unit): void {
    this.byId.delete(unit.id)
    if (this.occupied.get(unit.tile) === unit) this.occupied.delete(unit.tile)
    battle.emit({ name: 'destroyed', data: { unit: unit.id, type: unit.type, house: unit.house, x: unit.x, y: unit.y, crushed: !!unit.crushed } })
  }

  static get MOVEMENT () { return 2 }
  static get WINGED () { return 4 }
  static get HARVESTER () { return 16 }
  static get SANDWORM () { return 25 }
  static get ORNITHOPTER () { return 1 }
  static get DEVASTATOR () { return 11 }
  static get DEVASTATOR_REACH () { return 32 }
  static get INFANTRY () { return 2 }
  static get TROOPERS () { return 3 }
  static get RETREAT () { return 2 }
  // The movement types that smoke when hurt (tracked, harvester, wheeled), and for how many game ticks (the
  // original's 32 smoke frames, 4 unit ticks of 5 game ticks each)
  static get SMOKES () { return [1, 2, 3] }
  static get SMOKE_TICKS () { return 640 }
  // A deviated unit's count, and the game ticks between its points back
  static get DEVIATED () { return 120 }
  static get DEVIATION_EVERY () { return 60 }
  // The explosion of a spice bloom bursting
  static get BLOOM_TREMOR () { return 19 }
  static get SABOTEUR () { return 6 }
  // The unit table's flag for vehicles that leave tracks and drive over soldiers (OpenDUNE's isTracked)
  static get TRACKED () { return 0x20 }
  // How near the middle of a tile a tracked vehicle kills a soldier there (in 256ths)
  static get CRUSH_DISTANCE () { return 48 }
  // The kinds of ground tracks show on (the landscape table's plain sand and dunes)
  static get TRACKED_GROUND () { return [0, 2] }

  tick (battle: Battle): void {
    const span = [...this.clock.ticks()].length
    for (const u of this.all()) if (u.smoking) u.smoking = Math.max(0, u.smoking - span)
    for (const t of this.clock.ticks()) {
      if (t % Units.DEVIATION_EVERY) continue
      for (const u of this.all()) if (u.deviated) this.undeviate(battle, u, 1)
    }
    for (const u of this.all()) {
      // A unit waiting for the carryall it has called holds still (its route kept for where it is to be taken)
      if (!this.byId.has(u.id) || u.inside || u.carriedBy) continue
      this.brain.think(battle, u)
      this.mover.look(battle, u)
    }
    for (const t of this.clock.ticks()) {
      if (this.nextMove > t) continue
      this.nextMove = t + Units.MOVEMENT
      for (const u of this.all()) {
        if (u.inside || u.hp <= 0) continue
        // Waiting for its carryall, it finishes the step it is on and stops at the tile's middle
        if (u.carriedBy && UnitMover.centred(u)) continue
        // Held on its tile a while (a sandworm between steps: Sandworms)
        if (u.holdUntil && u.holdUntil > t) continue
        if (this.move(battle, u)) this.crush(battle, u)
      }
    }
    // An ornithopter fires only as its runs at its target have it (Ornithopters)
    for (const u of this.all()) if (this.byId.has(u.id) && !u.inside && u.type !== Units.ORNITHOPTER) this.weapons.fire(battle, u)
    for (const u of this.all()) {
      if (u.hp > 0) continue
      // A Devastator destroyed goes up as it would destroying itself (UNIT.EMC's Die for it)
      if (u.type === Units.DEVASTATOR && !u.blown && !u.inside && this.bullets) this.bullets.explosionMultiple(battle, u.x, u.y, Units.DEVASTATOR_REACH)
      // A harvester destroyed spills its load round it (OpenDUNE's Unit_Damage: a circle of its spice / 32)
      if (u.type === Units.HARVESTER && !u.inside && u.spice >= 32) battle.spice.field(battle.landscape, u.tile, u.spice >> 5)
      this.remove(battle, u)
    }
  }

  /** One movement tick of a unit: the tiles it stands on and sees follow it. Whether it moved. */
  move (battle: Battle, u: Unit): boolean {
    const from = u.tile
    if (!this.mover.step(battle, u)) return false
    if (u.tile === from) return true
    if (this.occupied.get(from) === u) this.occupied.delete(from)
    // A unit on the ground moving into another house's structure goes in (an aircraft flies over)
    const s = this.grounded(u) ? battle.structures.at(u.tile) : null
    if (s && !battle.houses.allied(s.house, u.house)) {
      this.enterStructure(battle, u, s)
      return false
    }
    if (this.grounded(u)) this.occupied.set(u.tile, u)
    battle.landscape.reveal(u.house, u.tile, this.catalogue.unit(u.type).fogUncoverRadius)
    // A spice bloom driven onto bursts, and takes the unit with it (OpenDUNE's Unit_Move: not a sandworm or a flyer)
    if (u.type !== Units.SANDWORM && this.grounded(u) && this.burst(battle, u.tile)) return false
    return true
  }

  /**
   * A soldier going into another house's structure (OpenDUNE's Unit_EnterStructure): a saboteur blows it up (500
   * damage); else one below a quarter of its hit points is taken (its house is the soldier's, and so is a unit inside
   * it), or it takes the soldier's hit points twice over, at most half its own. The soldier is gone either way.
   */
  enterStructure (battle: Battle, u: Unit, s: Structure): void {
    const si = this.catalogue.structure(s.type)
    if (u.type === Units.SABOTEUR) {
      s.hp = Math.max(0, s.hp - 500)
    } else if (s.hp < (si.hitpoints >> 2)) {
      battle.structures.takeOver(battle, s, u.house)
      const inside = s.docked ? this.get(s.docked) : null
      if (inside) inside.house = u.house
    } else {
      s.hp = Math.max(0, s.hp - Math.min(u.hp * 2, s.hp >> 1))
    }
    this.vanish(u)
  }

  /** A unit gone from the battle without dying (into a structure): no death for the pages to show. */
  vanish (unit: Unit): void {
    this.byId.delete(unit.id)
    if (this.occupied.get(unit.tile) === unit) this.occupied.delete(unit.tile)
  }

  /**
   * A tracked vehicle near the middle of its tile drives over any enemy foot soldier there, leaving his remains;
   * with none, on bare sand or dunes, it leaves tracks for its facing.
   */
  crush (battle: Battle, u: Unit): void {
    if (!(this.catalogue.unit(u.type).unitFlags & Units.TRACKED)) return
    const [cx, cy] = TileMath.centre(u.tile)
    if (TileMath.distance(u.x, u.y, cx, cy) >= Units.CRUSH_DISTANCE) return
    const tile = u.tile
    const victim = this.all().find((v) => v.tile === tile && v.hp > 0 && this.mover.crushable(battle, u, v))
    if (victim) {
      victim.hp = 0
      victim.crushed = true
      this.animations.start(battle, tile, GroundAnimations.REMAINS_GROUP, GroundAnimations.crushed(battle.landscape.isSand(tile)))
      return
    }
    if (!Units.TRACKED_GROUND.includes(battle.landscape.kind(tile)) || battle.landscape.overlays[tile] !== undefined) return
    this.animations.start(battle, tile, GroundAnimations.TRACKS_GROUP, GroundAnimations.tracks(((u.facing + 16) >> 5) & 7))
  }

  /**
   * Every unit's state, and whether it holds its tile (two units may stand on one for a while, as when one drives
   * onto a tile another reached first; the one the map knows must come back the same).
   */
  snapshot (): Record<string, UnitSnapshot> {
    const out: Record<string, UnitSnapshot> = {}
    for (const u of this.byId.values()) {
      out[u.id] = u.snapshot()
      out[u.id].holds = this.occupied.get(u.tile) === u
    }
    return out
  }

  restore (s: Record<string, UnitSnapshot>): void {

    this.byId.clear()
    this.occupied.clear()
    for (const id of Object.keys(s)) {
      const { holds, ...rest } = s[id]
      const u = Unit.from(rest)
      this.byId.set(u.id, u)
      // Saves from before the map's occupant was kept: each grounded unit holds its tile
      const held = holds === undefined ? !u.inside && this.grounded(u) : holds
      if (held) this.occupied.set(u.tile, u)
      this.next = Math.max(this.next, u.id + 1)
    }
  }
}
