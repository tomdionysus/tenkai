// The computer's teams, as the original's (OpenDUNE's GameLoop_Team, the Amiga program's at $29ef4, and TEAM.EMC run
// on the script machine with TeamFunctions): the scenario's teams, each of a house, an action (Normal, Staging,
// Flee, Kamikaze, Guard), a movement type and its fewest and most members. Every 5 to 12 game ticks (5 + a random
// 0-7) each team of a house whose AI is awake waits out its script's delay or runs one instruction of it: a Normal
// team short of members, or spread out (its average distance over its minimum), goes Staging; it takes in one more
// unit, finds a target if it has none and sends its members at it, and waits; a Staging team gathers its members
// and, once it has its minimum, goes back to its own action. A house's AI wakes when it sees a unit (on the ground)
// of a house it is not allied with, or one of its own is seen by one (OpenDUNE's Unit_HouseUnitCount_Add); the
// houses a person plays never run teams.
//
// A computer house's unit hurt by a shot (OpenDUNE's Map_MakeExplosion) turns on the shooter: a team's Staging member
// leaves the team and hunts; a team going for an unarmed unit goes for the shooter instead; a scenario unit on guard
// hunts; and one with no target, or out of range of it, takes the shooter as its target.

import { ScriptEngine } from './ScriptEngine.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameClock } from './GameClock.ts'
import type { ScriptMachine } from './ScriptMachine.ts'
import type { Unit } from './Unit.ts'
import type { ScenarioTeam, ScriptEngineSnapshot, Target } from './types.ts'

/**
 * A team: its index, house, action (and the action it began with), its members' movement type, its fewest and most
 * members, its position (a tile), its target and its TEAM.EMC engine.
 */
export interface Team {
  index: number
  house: number
  action: number
  actionStart: number
  movementType: number
  minMembers: number
  maxMembers: number
  position: number
  target: Target | null
  script: ScriptEngine
}

/** What a team's script runs for: the battle and the team. */
export interface TeamOwner {
  battle: Battle
  team: Team
}

/** The teams as saved: each with its engine's state. */
export interface TeamsSnapshot {
  next: number
  teams: (Omit<Team, 'script'> & { script: ScriptEngineSnapshot })[]
}

/** The options of {@link Teams}. */
export interface TeamsOptions {
  list?: Pick<ScenarioTeam, 'house' | 'ai' | 'movement' | 'min' | 'max'>[]
  clock: GameClock
  catalogue: Catalogue
  scripts: ScriptMachine<TeamOwner>
  entries: number[]
}

export class Teams {
  declare key: 'teams'
  declare clock: GameClock
  declare catalogue: Catalogue
  declare scripts: ScriptMachine<TeamOwner>
  declare entries: number[]
  declare teams: Team[]
  declare next: number

  /**
   * @param options
   * @param options.list The scenario's teams: { house, ai, movement, min, max }
   * @param options.clock
   * @param options.catalogue
   * @param options.scripts TEAM.EMC with TeamFunctions
   * @param options.entries TEAM.EMC's entry by team action
   */
  constructor ({ list = [], clock, catalogue, scripts, entries }: TeamsOptions) {
    this.key = 'teams'
    this.clock = clock
    this.catalogue = catalogue
    this.scripts = scripts
    this.entries = entries
    this.teams = list.map((t, index) => {
      const action = Teams.ACTIONS[t.ai] ?? 0
      const script = new ScriptEngine()
      script.reset(entries[action] ?? -1)
      return { index, house: t.house, action, actionStart: action, movementType: Teams.MOVEMENT[t.movement] ?? 0, minMembers: t.min, maxMembers: t.max, position: 0, target: null, script }
    })
    this.next = 0
  }

  // The scenario's letters: N Normal, S Staging, F Flee, K Kamikaze, G Guard; F foot, T tracked, H harvester, W wheeled, A air
  static get ACTIONS (): Record<string, number> { return { N: 0, S: 1, F: 2, K: 3, G: 4 } }
  static get MOVEMENT (): Record<string, number> { return { F: 0, T: 1, H: 2, W: 3, A: 4 } }
  static get STAGING () { return 1 }
  static get WINGED () { return 4 }
  static get HUNT () { return 11 }
  static get GUARD () { return 3 }

  byIndex (i: number): Team | null {
    return this.teams[i] || null
  }

  tick (battle: Battle): void {
    for (const t of this.clock.ticks()) {
      if (this.next > t) continue
      this.next = t + 5 + (battle.random.next() & 7)
      this.wake(battle)
      for (const team of this.teams) {
        const house = battle.houses.get(team.house)
        if (!house || !house.aiActive || !battle.houses.computerRules(team.house)) continue
        if (team.script.delay > 0) {
          team.script.delay--
          continue
        }
        if (!team.script.running) continue
        this.scripts.step(team.script, { battle, team })
      }
    }
  }

  /** Houses waking: each that sees a ground unit of a house it is not allied with, and that unit's house. */
  wake (battle: Battle): void {
    const houses = battle.houses.all()
    for (const u of battle.units.all()) {
      if (u.inside || u.hp <= 0 || this.catalogue.unit(u.type).movementType === Teams.WINGED) continue
      for (const h of houses) {
        if (h.number === u.house || battle.houses.allied(h.number, u.house)) continue
        // A unit's house is in the battle
        if (h.aiActive && battle.houses.get(u.house)!.aiActive) continue
        if (!battle.landscape.hasSeen(h.number, u.tile)) continue
        h.aiActive = true
        battle.houses.get(u.house)!.aiActive = true

      }
    }
  }

  /** A unit hurt by a shot from `attacker` (a unit): a computer house's turns on it (see above). */
  provoked (battle: Battle, u: Unit, attacker: Unit | null): void {
    if (!attacker || attacker === u || !battle.houses.computerRules(u.house) || battle.houses.allied(u.house, attacker.house)) return
    const team = u.team ? this.byIndex(u.team - 1) : null
    if (team) {
      if (team.action === Teams.STAGING) {
        u.team = 0
        u.action = Teams.HUNT
        return
      }
      const target = team.target && team.target.unit !== undefined ? battle.units.get(team.target.unit) : null
      if (target && this.catalogue.unit(target.type).bulletType < 0) team.target = { unit: attacker.id }
      return
    }
    const info = this.catalogue.unit(u.type)
    if (info.bulletType < 0) return
    if (u.action === Teams.GUARD && u.byScenario) u.action = Teams.HUNT
    if (u.target && u.action !== Teams.HUNT) return
    const current = u.target && u.target.unit !== undefined ? battle.units.get(u.target.unit) : null
    if (current && Math.max(Math.abs((current.x >> 8) - (u.x >> 8)), Math.abs((current.y >> 8) - (u.y >> 8))) <= info.fireDistance) return
    u.target = { unit: attacker.id }
  }

  snapshot (): TeamsSnapshot {
    return { next: this.next, teams: this.teams.map((t) => Object.assign({}, t, { target: t.target ? Object.assign({}, t.target) : null, script: t.script.snapshot() })) }
  }

  restore (s: TeamsSnapshot): void {

    this.next = s.next
    this.teams = s.teams.map((t) => Object.assign({}, t, { target: t.target ? Object.assign({}, t.target) : null, script: ScriptEngine.from(t.script) }))
  }
}
