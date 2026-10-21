// What every kind of thing in the game is: the buildings (the player's 1-40 and the alien race's 80-119), the ores,
// the ships, their weapons and shields, the missiles and the blueprints, by number and by name, from the exported
// tables (rules.json, military.json and the race's data file of scenarios.json).

import type { BlueprintRule, BuildingRule, MilitaryData, MissileRule, OreRule, RulesData, ScenarioBuilding, ScenarioRaceData, ShipRule, WeaponRule } from './types.ts'

/** An ore by name. */
export interface OreKind extends OreRule {
  name: string
}

/** One of the player's building kinds: its rules, its name and its type number (1-40). */
export interface PlayerBuildingKind extends BuildingRule {
  name: string
  type: number
  alien?: undefined
}

/**
 * A building kind of either side: the player's (rules.json's) or the alien race's (its data file's, `alien`), so a
 * field only one side has is optional.
 */
export interface BuildingKind extends Partial<BuildingRule>, Partial<Omit<ScenarioBuilding, 'name'>> {
  name: string
  type: number
  cells: number
  armour: number
  alien?: boolean
}

/** A ship kind by name. */
export interface ShipKind extends ShipRule {
  name: string
}

/** A ship's weapon or shield by name. */
export interface WeaponKind extends WeaponRule {
  name: string
}

/** A missile kind by name and its place in the list. */
export interface MissileKind extends MissileRule {
  name: string
  index: number
}

/** A Sci-Tek blueprint by name. */
export interface BlueprintKind extends BlueprintRule {
  name: string
}

/** The options of a {@link Catalogue}. */
export interface CatalogueOptions {
  rules: RulesData
  military: MilitaryData
  race?: ScenarioRaceData | null
}

export class Catalogue {
  declare rules: RulesData
  declare military: MilitaryData
  declare ores: OreKind[]
  declare buildings: (BuildingKind | undefined)[]
  declare byName: Record<string, PlayerBuildingKind>
  declare powerOrder: number[]
  declare ships: ShipKind[]
  declare weapons: WeaponKind[]
  declare missiles: MissileKind[]
  declare blueprints: BlueprintKind[]
  declare race: ScenarioRaceData | null

  /**
   * @param options
   * @param options.rules rules.json
   * @param options.military military.json
   * @param options.race The alien race's data file (a scenario's `data`), or null before a race is chosen
   */
  constructor ({ rules, military, race = null }: CatalogueOptions) {
    this.rules = rules
    this.military = military
    this.ores = Object.entries(rules.ores).sort((a, b) => a[1].index - b[1].index).map(([name, o]) => Object.assign({ name }, o))
    const players: PlayerBuildingKind[] = []
    for (const [name, b] of Object.entries(rules.buildings)) players[b.id] = Object.assign({ name, type: b.id }, b)
    this.buildings = players
    this.byName = {}
    for (const b of players) if (b) this.byName[b.name] = b
    this.powerOrder = rules.power.order.map((name) => this.byName[name].type)
    this.ships = Object.entries(rules.ships).sort((a, b) => a[1].index - b[1].index).map(([name, s]) => Object.assign({ name }, s))
    this.weapons = Object.entries(rules.weapons).sort((a, b) => a[1].index - b[1].index).map(([name, w]) => Object.assign({ name }, w))
    this.missiles = Object.entries(rules.missiles).map(([name, m], index) => Object.assign({ name, index }, m))
    this.blueprints = Object.entries(rules.blueprints).sort((a, b) => a[1].number - b[1].number).map(([name, b]) => Object.assign({ name }, b))
    this.race = null
    if (race) this.join(race)
  }

  /** The alien race's buildings take the types 80-119. */
  join (race: ScenarioRaceData): void {
    this.race = race
    for (const b of race.buildings) {
      if (!b) continue
      const kind: BuildingKind = Object.assign({ alien: true }, b, { type: b.type, name: b.name || 'BUILDING ' + b.type })
      this.buildings[b.type] = kind
    }
  }

  building (type: number): BuildingKind | null {
    return this.buildings[type] || null
  }

  /** A building kind's type number by its name. */
  type (name: string): number {
    const b = this.byName[name]
    if (!b) throw new Error('no building ' + name)
    return b.type
  }

  ore (name: string): number {
    return this.ores.findIndex((o) => o.name === name)
  }

  ship (name: string): ShipKind | null {
    return this.ships.find((s) => s.name === name) || null
  }

  shipByCode (code: number): ShipKind | null {
    return this.ships.find((s) => s.code === code) || null
  }

  missile (name: string): MissileKind | null {
    return this.missiles.find((m) => m.name === name) || null
  }

  blueprint (name: string): BlueprintKind | null {
    return this.blueprints.find((b) => b.name === name) || null
  }
}
