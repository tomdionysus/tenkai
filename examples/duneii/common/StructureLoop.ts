// The original's structure loop (the Amiga program's GameLoop_Structure at $28178; OpenDUNE's), run for every game
// tick the clock moves through, on the original's deadlines: the structure step every (15, 7, 30) game ticks by the
// game speed (upgrading, repairing or building; the computer's upkeep is its player's, ComputerPlayer), decay every (10800, 5400, 21600) from
// the second campaign, the script every 5 (up to 3 instructions of BUILD.EMC, after its delay) and the palace's
// countdown every 60. Concrete and walls are ground, not structures, here.

import { Structure } from './Structure.ts'
import { FixedPoint } from './FixedPoint.ts'
import type { Battle } from './Battle.ts'
import type { Buildable } from './Buildable.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameClock } from './GameClock.ts'
import type { GameSpeed } from './GameSpeed.ts'
import type { House } from './House.ts'
import type { Production } from './Production.ts'
import type { RepairFacility } from './RepairFacility.ts'
import type { ScriptMachine } from './ScriptMachine.ts'
import type { StructureAnimator } from './StructureAnimator.ts'
import type { StructureScriptOwner } from './StructureFunctions.ts'
import type { HouseInfo, StructureInfo } from './types.ts'

/** The options of a {@link StructureLoop}. */
export interface StructureLoopOptions {
  catalogue: Catalogue
  clock: GameClock
  speed: GameSpeed
  production: Production
  buildable: Buildable
  scripts: ScriptMachine<StructureScriptOwner>
  entries: number[]
  campaign: number
  animator: StructureAnimator
  repairs?: RepairFacility | null
}

/** The game ticks of the loop's next steps. */
export interface StructureLoopDeadlines {
  structure: number
  degrade: number
  script: number
  palace: number
}

/** Which of the loop's steps are due on a game tick. */
export interface StructureLoopDue {
  structure: boolean
  degrade: boolean
  script: boolean
  palace: boolean
}

export class StructureLoop {
  declare repairs: RepairFacility | null
  declare animator: StructureAnimator
  declare key: 'structureLoop'
  declare catalogue: Catalogue
  declare clock: GameClock
  declare speed: GameSpeed
  declare production: Production
  declare buildable: Buildable
  declare scripts: ScriptMachine<StructureScriptOwner>
  declare entries: number[]
  declare campaign: number
  declare next: StructureLoopDeadlines

  /**
   * @param options
   * @param options.catalogue
   * @param options.clock
   * @param options.speed
   * @param options.production
   * @param options.buildable
   * @param options.scripts BUILD.EMC with its functions
   * @param options.entries BUILD.EMC's entry point per structure type
   * @param options.campaign The original's campaign number (0 for the first mission)
   * @param options.animator The structures' animations, a command a game tick
   * @param options.repairs The repair facilities' repairing
   */
  constructor ({ catalogue, clock, speed, production, buildable, scripts, entries, campaign, animator, repairs = null }: StructureLoopOptions) {
    this.repairs = repairs
    this.animator = animator
    this.key = 'structureLoop'
    this.catalogue = catalogue
    this.clock = clock
    this.speed = speed
    this.production = production
    this.buildable = buildable
    this.scripts = scripts
    this.entries = entries
    this.campaign = campaign
    this.next = { structure: 0, degrade: 0, script: 0, palace: 0 }
  }

  static get PALACE () { return 2 }
  static get REPAIR () { return 13 }

  /** Starts a structure's script at its type's entry (OpenDUNE's Script_Reset and Script_Load). */
  load (s: Structure): void {
    s.script.reset(this.entries[s.type] ?? -1)
    s.script.variables[0] = 0
    s.script.variables[4] = 0
  }

  tick (battle: Battle): void {
    for (const t of this.clock.ticks()) this.gameTick(battle, t)
  }

  gameTick (battle: Battle, t: number): void {
    this.animator.tick(battle, t)
    const due = { structure: false, degrade: false, script: false, palace: false }
    if (this.next.structure <= t) {
      due.structure = true
      this.next.structure = t + this.speed.adjust(15, 7, 30, false)
    }
    if (this.next.degrade <= t && this.campaign > 1) {
      due.degrade = true
      this.next.degrade = t + this.speed.adjust(10800, 5400, 21600, false)
    }
    if (this.next.script <= t) {
      due.script = true
      this.next.script = t + 5
    }
    if (this.next.palace <= t) {
      due.palace = true
      this.next.palace = t + 60
    }
    if (!due.structure && !due.degrade && !due.script && !due.palace) return
    for (const s of battle.structures.all()) {
      if (s.notOnMap || !battle.structures.get(s.id)) continue
      this.structure(battle, s, due)
    }
  }

  structure (battle: Battle, s: Structure, due: StructureLoopDue): void {
    const si = this.catalogue.structure(s.type)
    const house = battle.houses.get(s.house)!
    if (due.palace && s.type === StructureLoop.PALACE && s.countDown !== 0) s.countDown--
    if (due.degrade && s.degrades && s.hp > si.hitpoints >> 1) {
      const houseInfo: Partial<HouseInfo> = this.catalogue.houses[s.house] || {}
      battle.structures.damage(battle, s, (houseInfo.degradingAmount || 0) + 1)
    }
    // A destroyed structure only runs its script on its way out
    if (due.structure && !s.dying) {
      if (s.upgrading) this.upgrade(battle, s, si, house)
      else if (s.repairing) this.repair(battle, s, si, house)
      else {
        this.production.step(battle, s)
        if (this.repairs && s.type === StructureLoop.REPAIR) this.repairs.step(battle, s, si, house)
      }
    }
    if (due.script) this.script(battle, s)
  }

  /** An upgrade step: buildCredits / 40 a step, 5 off the time left; at its end the level goes up. */
  upgrade (battle: Battle, s: Structure, si: StructureInfo, house: House): void {
    const cost = Math.trunc(si.buildCredits / 40)
    if (house.credits < cost) {
      s.upgrading = false
      return
    }
    house.credits -= cost
    s.upgradeTimeLeft = ((s.upgradeTimeLeft - 5) << 24) >> 24
    if (s.upgradeTimeLeft > 0) return
    s.upgradeLevel++
    s.upgrading = false
    if (s.house === 2 && s.type === 4 && s.upgradeLevel === 2) s.upgradeLevel = 3
    s.upgradeTimeLeft = this.buildable.upgradable(s, house.structuresBuilt) ? 100 : 0
  }

  /** A repair step: 5 hit points (3 under the computer rules before the third campaign) for their share of the cost. */
  repair (battle: Battle, s: Structure, si: StructureInfo, house: House): void {
    const cost = FixedPoint.mul(si.buildCredits, FixedPoint.div(si.hitpoints, 2))
    if (house.credits < cost) {
      s.repairing = false
      return
    }
    house.credits -= cost
    s.hp += !this.production.computerRules(battle, s) || this.campaign >= 3 ? 5 : 3
    if (s.hp > si.hitpoints) {
      s.hp = si.hitpoints
      s.repairing = false
      s.onHold = false
    }
  }

  /** The script tick: its delay, else up to 3 instructions (a stopped script starts again). */
  script (battle: Battle, s: Structure): void {
    if (s.script.delay !== 0) {
      s.script.delay--
      return
    }
    if (!s.script.running) {
      this.load(s)
      return
    }
    // Three instructions whatever they do (a Delay takes effect from the next script tick), as the original
    for (let i = 0; i < 3; i++) {
      if (!this.scripts.step(s.script, { battle, structure: s })) break
    }
  }

  snapshot (): { next: StructureLoopDeadlines } {
    return { next: Object.assign({}, this.next) }
  }

  restore (s: { next: StructureLoopDeadlines }): void {

    this.next = Object.assign({}, s.next)
  }
}
