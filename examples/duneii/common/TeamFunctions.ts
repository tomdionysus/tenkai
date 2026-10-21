// TEAM.EMC's functions (OpenDUNE's Script_Team_*, the Amiga program's table beside the unit and structure ones), for
// the team whose script is running: its members (the units whose team is its index + 1), taking in the nearest unit
// that may join (one the scenario placed or a reinforcement brought, of the team's movement type, not a saboteur:
// one in no team, else one from a team over its minimum), the members' average place (the team's position) and
// distance from it, gathering stragglers there, finding a target and sending every member at it from a random side,
// and changing the team's script (its action) when it is short of members or spread out.

import { MapGrid } from './MapGrid.ts'
import { TileMath } from './TileMath.ts'
import { TargetFinder } from './TargetFinder.ts'
import { UnitMover } from './UnitMover.ts'
import { UnitWeapons } from './UnitWeapons.ts'
import type { Battle } from './Battle.ts'
import type { Bullets } from './Bullets.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GeneralFunctions } from './GeneralFunctions.ts'
import type { Structure } from './Structure.ts'
import type { Team, TeamOwner, Teams } from './Teams.ts'
import type { Unit } from './Unit.ts'
import type { ScriptFunction, Target } from './types.ts'

/** The options of {@link TeamFunctions}. */
export interface TeamFunctionsOptions {
  catalogue: Catalogue
  general: GeneralFunctions
  mover: UnitMover
  targets: TargetFinder
  bullets: Bullets
  entries: number[]
}

export class TeamFunctions {
  declare catalogue: Catalogue
  declare general: GeneralFunctions
  declare mover: UnitMover
  declare targets: TargetFinder
  declare bullets: Bullets
  declare entries: number[]

  /**
   * @param options
   * @param options.catalogue
   * @param options.general
   * @param options.mover
   * @param options.targets
   * @param options.bullets For Tile_MoveByRandom's scatter
   * @param options.entries TEAM.EMC's entry point by team action
   */
  constructor ({ catalogue, general, mover, targets, bullets, entries }: TeamFunctionsOptions) {
    this.catalogue = catalogue
    this.general = general
    this.mover = mover
    this.targets = targets
    this.bullets = bullets
    this.entries = entries
  }

  static get SABOTEUR () { return 6 }
  static get KAMIKAZE () { return 3 }
  // Unit actions
  static get ATTACK () { return 0 }
  static get MOVE () { return 1 }
  static get GUARD () { return 3 }

  /** The table by slot: each (engine, { battle, team }) to a word. */
  table (): ScriptFunction<TeamOwner>[] {
    const g = this.general
    const none = () => 0
    return [
      (e) => g.delay(e),                                  // $00 Delay
      none,                                               // $01 DisplayText (the computer's only)
      (e, o) => this.members(o.battle, o.team),           // $02 GetMembers
      (e, o) => this.addClosestUnit(o.battle, o.team),    // $03 AddClosestUnit
      (e, o) => this.averageDistance(o.battle, o.team),   // $04 GetAverageDistance
      (e, o) => this.gather(o.battle, o.team, e.peek(0)), // $05 Unknown0543
      (e, o) => this.findBestTarget(o.battle, o.team),    // $06 FindBestTarget
      (e, o) => this.attack(o.battle, o.team),            // $07 Unknown0788
      (e, o) => this.load(o.team, e.peek(0)),             // $08 Load
      (e, o) => this.load(o.team, o.team.actionStart),    // $09 Load2
      (e) => g.delayRandom(e),                            // $0a DelayRandom
      none,                                               // $0b DisplayModalMessage
      (e, o) => o.team.minMembers,                        // $0c GetVariable6
      (e, o) => (o.team.target ? 1 : 0),                  // $0d GetTarget
      none                                                // $0e NoOperation
    ]
  }

  /** The team's members. */
  list (battle: Battle, t: Team): Unit[] {
    return battle.units.all().filter((u) => u.team === t.index + 1 && u.hp > 0)
  }

  members (battle: Battle, t: Team): number {
    return this.list(battle, t).length
  }

  /** Takes in the unit nearest the team that may join it; the room left after (0 when none joined or none is left). */
  addClosestUnit (battle: Battle, t: Team, teams: Teams | null = battle.teams): number {
    if (this.members(battle, t) >= t.maxMembers) return 0
    const at = MapGrid.centre(t.position)
    let free: Unit | null = null
    let freeD = 0
    let other: Unit | null = null
    let otherD = 0
    for (const u of battle.units.all()) {
      if (u.house !== t.house || !u.byScenario || u.hp <= 0 || u.inside || u.type === TeamFunctions.SABOTEUR) continue
      if (this.catalogue.unit(u.type).movementType !== t.movementType) continue
      const d = TileMath.distance(at.x, at.y, u.x, u.y)
      if (!u.team) {
        if (freeD !== 0 && d >= freeD) continue
        freeD = d
        free = u
        continue
      }
      const t2 = teams && teams.byIndex(u.team - 1)
      if (!t2 || this.members(battle, t2) <= t2.minMembers) continue
      if (otherD !== 0 && d >= otherD) continue
      otherD = d
      other = u
    }
    const u = free || other
    if (!u) return 0
    u.team = t.index + 1
    return t.maxMembers - this.members(battle, t)
  }

  /** The members' average tile becomes the team's position; their average distance from it (tiles, rounded up). */
  averageDistance (battle: Battle, t: Team): number {
    const list = this.list(battle, t)
    if (!list.length) return 0
    let sx = 0
    let sy = 0
    for (const u of list) {
      sx += (u.x >> 8) & 63
      sy += (u.y >> 8) & 63
    }
    t.position = MapGrid.pack(Math.floor(sx / list.length), Math.floor(sy / list.length))
    const at = MapGrid.centre(t.position)
    let sum = 0
    for (const u of list) sum += TargetFinder.distance(u, at.x, at.y)
    return Math.floor(sum / list.length)
  }

  /**
   * Gathers the team (OpenDUNE's Script_Team_Unknown0543): each member further than `distance` from the team's
   * position (or not much nearer its own goal than the team is) is sent to a random place within that distance of
   * it; the rest guard. The number sent.
   */
  gather (battle: Battle, t: Team, distance: number): number {
    let count = 0
    const at = MapGrid.centre(t.position)
    for (const u of this.list(battle, t)) {
      const toTeam = TargetFinder.distance(u, at.x, at.y)
      let toGoal = 64
      let teamToGoal = 64
      if (u.goal >= 0 && u.route.length) {
        const g = MapGrid.centre(u.goal)
        toGoal = TargetFinder.distance(u, g.x, g.y)
        teamToGoal = (TileMath.distance(at.x, at.y, g.x, g.y) + 0x80) >> 8
      }
      if ((toGoal < teamToGoal && distance + 2 < toTeam) || (toGoal >= teamToGoal && toTeam > distance)) {
        u.action = TeamFunctions.MOVE
        u.target = null
        const [ox, oy] = this.bullets.scatter(battle, distance << 4)
        const x = Math.max(0, Math.min(63, (at.x + ox) >> 8))
        const y = Math.max(0, Math.min(63, (at.y + oy) >> 8))
        this.mover.go(battle, u, MapGrid.pack(x, y))
        count++
        continue
      }
      u.action = TeamFunctions.GUARD
      UnitMover.stop(u)
    }
    return count
  }

  /** The first member's best target (a structure first for a kamikaze team) becomes the team's. */
  findBestTarget (battle: Battle, t: Team): number {
    for (const u of this.list(battle, t)) {
      const target = this.targets.best(battle, u, t.action === TeamFunctions.KAMIKAZE ? TargetFinder.STRUCTURE_FIRST : TargetFinder.ANY)
      if (!target) continue
      t.target = target
      return 1
    }
    return 0
  }

  /**
   * Every member at the team's target (OpenDUNE's Script_Team_Unknown0788): one already attacking it and on its way
   * or in range is left be; the others attack it, going to a place at their range from it on a random side of their
   * own quarter (or the target's tile, when something is there). With no target, they guard.
   */
  attack (battle: Battle, t: Team): number {
    if (!t.target) return 0
    const target = this.resolve(battle, t.target)
    if (!target) {
      t.target = null
      return 0
    }
    const at = UnitWeapons.isStructure(target) ? MapGrid.centre(target.tile) : { x: target.x, y: target.y }
    for (const u of this.list(battle, t)) {
      const info = this.catalogue.unit(u.type)
      const reach = info.fireDistance << 8
      const same = u.target && ((u.target.unit !== undefined && u.target.unit === t.target.unit) || (u.target.structure !== undefined && u.target.structure === t.target.structure))
      if (u.action === TeamFunctions.ATTACK && same) {
        if (u.route.length) continue
        if (TileMath.distance(u.x, u.y, at.x, at.y) < reach) continue
      }
      u.action = TeamFunctions.ATTACK
      const facing = ((TileMath.direction(at.x, at.y, u.x, u.y) & 0xc0) + (battle.random.next() & 127)) & 255
      const [x, y] = TileMath.moveBy(at.x, at.y, facing, reach)
      const tile = MapGrid.pack(Math.max(0, Math.min(63, x >> 8)), Math.max(0, Math.min(63, y >> 8)))
      const busy = battle.units.at(tile) || battle.structures.at(tile)
      this.mover.go(battle, u, busy ? MapGrid.pack(at.x >> 8, at.y >> 8) : tile)
      u.target = Object.assign({}, t.target)

    }
    return 0
  }

  /** A target { unit } or { structure } while it is still there. */
  resolve (battle: Battle, target: Target): Unit | Structure | null {
    if (target.unit !== undefined) {
      const u = battle.units.get(target.unit)
      return u && u.hp > 0 && !u.inside ? u : null
    }
    // Not a unit: a structure
    const s = battle.structures.get(target.structure as number)
    return s && !s.dying ? s : null
  }

  /** The team's script becomes its action's (when it is not already). */
  load (t: Team, action: number): number {

    if (t.action === action) return 0
    t.action = action
    t.script.reset(this.entries[action] ?? -1)
    return 0
  }
}
