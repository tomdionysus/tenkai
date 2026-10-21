// The player's warnings, as the original gives them (OpenDUNE's Unit_HouseUnitCount_Add and
// Structure_HouseUnderAttack, their feedback messages): when a house a person plays first sees a unit of a house it
// is not allied with (an ordinary unit; not a sandworm, Sandworms' Wormsign!), unless it was warned in the last 8
// house ticks: a saboteur, Saboteur approaching; in the first two scenarios, Enemy unit approaching; after them, the
// unit's house approaching (Harkonnen approaching, ...). When a shot hits one of its structures, unless it was told in
// the last 8 house ticks, Base is under attack. (HouseLoop counts the timers down.)

import { UnitFlags } from './UnitFlags.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { House } from './House.ts'
import type { Structure } from './Structure.ts'
import type { Unit } from './Unit.ts'

export class Warnings {
  declare key: 'warnings'
  declare catalogue: Catalogue
  declare scenario: number
  /** The units each house has seen: { house: [ids] } */
  declare seen: Record<string, number[]>

  /**
   * @param options
   * @param options.catalogue
   * @param options.scenario The scenario's number in its campaign (1 the first)
   */
  constructor ({ catalogue, scenario = 1 }: { catalogue: Catalogue, scenario?: number }) {
    this.key = 'warnings'
    this.catalogue = catalogue
    this.scenario = scenario
    /** The units each house has seen: { house: [ids] } */
    this.seen = {}
  }

  static get SANDWORM () { return 25 }
  static get SABOTEUR () { return 6 }
  static get TIMER () { return 8 }
  // DUNE.ENG: Enemy unit approaching, Harkonnen approaching (and the other houses after it), Saboteur approaching,
  // Base is under attack
  static get ENEMY () { return 52 }
  static get HOUSE () { return 53 }
  static get SABOTEUR_APPROACHING () { return 59 }
  static get UNDER_ATTACK () { return 90 }

  tick (battle: Battle): void {
    for (const h of battle.houses.all()) {
      if (!h.player || h.computerRules) continue
      const seen = new Set(this.seen[h.number] || [])
      for (const u of battle.units.all()) {
        if (u.inside || u.hp <= 0 || u.type === Warnings.SANDWORM || seen.has(u.id)) continue
        if (battle.houses.allied(h.number, u.house) || !UnitFlags.has(this.catalogue.unit(u.type), 'isNormalUnit')) continue
        if (!battle.landscape.hasSeen(h.number, u.tile)) continue
        seen.add(u.id)
        if (h.timerUnitAttack) continue
        this.say(battle, h, this.approaching(u))
        h.timerUnitAttack = Warnings.TIMER
      }
      // Only units still there are remembered
      this.seen[h.number] = [...seen].filter((id) => battle.units.get(id))
    }
  }

  /** The message for an enemy unit first seen. */
  approaching (u: Unit): number {
    if (u.type === Warnings.SABOTEUR) return Warnings.SABOTEUR_APPROACHING
    return this.scenario < 3 ? Warnings.ENEMY : Warnings.HOUSE + u.house
  }

  /** A shot hit a structure: its house's player told the base is under attack (not again for 8 house ticks). */
  structureHit (battle: Battle, s: Structure): void {
    const h = battle.houses.get(s.house)
    if (!h || !h.player || h.computerRules || h.timerStructureAttack) return
    this.say(battle, h, Warnings.UNDER_ATTACK)
    h.timerStructureAttack = Warnings.TIMER
  }

  say (battle: Battle, h: House, string: number): void {
    battle.emit({ name: 'message', data: { text: battle.strings[string] || '', importance: 1 }, to: { player: h.player } })
  }

  snapshot (): { seen: Record<string, number[]> } {
    const seen: Record<string, number[]> = {}
    for (const [h, ids] of Object.entries(this.seen)) seen[h] = ids.slice()
    return { seen }
  }

  restore (s: { seen?: Record<string, number[]> }): void {

    this.seen = {}
    for (const [h, ids] of Object.entries(s.seen || {})) this.seen[h] = ids.slice()
  }
}
