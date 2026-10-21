// Builds a battle from a scenario (data/scenarios/*.json) and the original's tables: the map from its seed,
// the spice fields, the houses, then its structures and units, everything wired to everything it needs. The one
// place the battle's parts are put together.

import { Airlift } from './Airlift.ts'
import { Sandworms } from './Sandworms.ts'
import { Reinforcements } from './Reinforcements.ts'
import { RepairFacility } from './RepairFacility.ts'
import { Bullets } from './Bullets.ts'
import { Palace } from './Palace.ts'
import { Starport } from './Starport.ts'
import { Ornithopters } from './Ornithopters.ts'
import { TargetFinder } from './TargetFinder.ts'
import { TeamFunctions } from './TeamFunctions.ts'
import { Teams } from './Teams.ts'
import { Warnings } from './Warnings.ts'
import { Random } from './Random.ts'
import { MapGenerator } from './MapGenerator.ts'
import { GroundTiles } from './GroundTiles.ts'
import { Landscape } from './Landscape.ts'
import { LandscapeTypes } from './LandscapeTypes.ts'
import { House } from './House.ts'
import { Houses } from './Houses.ts'
import { Spice } from './Spice.ts'
import { Catalogue } from './Catalogue.ts'
import { Pathfinder } from './Pathfinder.ts'
import { UnitMover } from './UnitMover.ts'
import { UnitWeapons } from './UnitWeapons.ts'
import { Harvesting } from './Harvesting.ts'
import { UnitBrain } from './UnitBrain.ts'
import { Units } from './Units.ts'
import { Impacts } from './Impacts.ts'
import { GroundAnimations } from './GroundAnimations.ts'
import { Production } from './Production.ts'
import { Structures } from './Structures.ts'
import { OrderBook } from './OrderBook.ts'
import { BattleRules } from './BattleRules.ts'
import { Battle } from './Battle.ts'
import { GameClock } from './GameClock.ts'
import { GameSpeed } from './GameSpeed.ts'
import { Buildable } from './Buildable.ts'
import { BuildLocation } from './BuildLocation.ts'
import { GeneralFunctions } from './GeneralFunctions.ts'
import { StructureFunctions } from './StructureFunctions.ts'
import { StructureLoop } from './StructureLoop.ts'
import { ScriptMachine } from './ScriptMachine.ts'
import { StructureRepair } from './StructureRepair.ts'
import { StructureUpgrade } from './StructureUpgrade.ts'
import { HouseRadar } from './HouseRadar.ts'
import { HousePower } from './HousePower.ts'
import { HouseLoop } from './HouseLoop.ts'
import { StructureAnimator } from './StructureAnimator.ts'
import type { BattleTables, Box, Scenario } from './types.ts'

/** The options of a {@link BattleBuilder}. */
export interface BattleBuilderOptions {
  tables: BattleTables
  strings?: string[]
  rate?: number
}

export class BattleBuilder {
  declare tables: BattleTables
  declare strings: string[]
  declare rate: number
  declare catalogue: Catalogue

  // The slabs and the wall, which clear no fog when the game starts
  static get NO_FOG () { return [0, 1, 14] }

  /**
   * @param options
   * @param options.tables { units, structures, landscape, houses, actions, iconmap, build } as loaded
   *   (build: BUILD.EMC's export, scripts/BUILD_EMC.json)
   * @param options.strings DUNE.ENG's texts (the messages)
   * @param options.rate The server's ticks a second
   */
  constructor ({ tables, strings = [], rate = 20 }: BattleBuilderOptions) {
    this.tables = tables
    this.strings = strings
    this.rate = rate
    this.catalogue = new Catalogue(tables)
  }

  /** The playable area for a MapScale (the original's three map sizes). */
  static limits (scale: number): Box {
    return [{ x: 1, y: 1, width: 62, height: 62 }, { x: 16, y: 16, width: 32, height: 32 }, { x: 21, y: 21, width: 21, height: 21 }][scale] || { x: 0, y: 0, width: 64, height: 64 }
  }

  /**
   * @param scenario The scenario's JSON
   * @param campaign Its campaign level (the scenario file's number)
   */
  build (scenario: Scenario, campaign: number): Battle {
    const catalogue = this.catalogue
    const iconMap = this.tables.iconmap.words || this.tables.iconmap
    const random = new Random()
    const map = new MapGenerator({ iconMap, random }).generate(scenario.map.seed)
    const tiles = new GroundTiles({ iconMap })
    const landscape = new Landscape({ ground: map.ground, kinds: map.landscape, kindsTable: catalogue.landscape, types: new LandscapeTypes({ iconMap }) })
    const spice = new Spice({ tiles, random })
    for (const t of scenario.map.field || []) spice.field(landscape, t)
    for (const t of scenario.map.bloom || []) spice.bloom(landscape, t)

    const houses = new Houses()
    for (const name of Object.keys(scenario.houses)) {
      const h = scenario.houses[name]
      houses.add(new House({ number: h.house, name, credits: h.Credits, quota: h.Quota, brain: h.Brain === 'H' ? 'human' : 'cpu', maxUnits: h.MaxUnit }))
    }
    // Houses the scenario places things for without settings (the original keeps every house)
    const named = catalogue.houses
    const ensure = (n: number): House => houses.get(n) || houses.add(new House({ number: n, name: named[n] ? named[n].name : 'House ' + n }))

    const pathfinder = new Pathfinder()
    const clock = new GameClock({ rate: this.rate })
    const animations = new GroundAnimations({ clock, iconMap })
    const speed = new GameSpeed()
    const mover = new UnitMover({ catalogue, pathfinder, speed })
    const impacts = new Impacts({ catalogue, spice, iconMap, explosions: (this.tables.explosions || {}).types || [] })
    const bullets = new Bullets({ catalogue, clock, impacts })
    const weapons = new UnitWeapons({ catalogue, speed, mover, impacts, bullets })
    const harvesting = new Harvesting({ mover, spice })
    const targets = new TargetFinder({ catalogue })
    const brain = new UnitBrain({ catalogue, mover, weapons, harvesting, bullets, ornithopters: new Ornithopters({ catalogue, mover, weapons, targets }) })
    const units = new Units({ catalogue, mover, brain, weapons, clock, animations })
    units.bullets = bullets
    // The original's campaign number counts from 0 (the scenario file's number less one)
    const campaignID = Math.max(0, campaign - 1)
    const buildable = new Buildable({ catalogue, campaign: campaignID })
    const location = new BuildLocation({ catalogue })
    const airlift = new Airlift({ mover, catalogue })
    const starport = new Starport({ choam: scenario.choam || {}, catalogue, clock, mover, airlift, scenario: campaign })
    const production = new Production({ catalogue, buildable, location, campaign: campaignID, airlift, starport })
    const power = new HousePower({ catalogue, radar: new HouseRadar() })
    const animator = new StructureAnimator({ catalogue, clock })
    const structures = new Structures({ catalogue, production, buildable, iconMap, power, animator, campaign: campaignID })
    const general = new GeneralFunctions({ random })
    const build = this.tables.build || { code: [], order: [] }
    const scripts = new ScriptMachine({ code: build.code, functions: new StructureFunctions({ catalogue, general, production, airlift, bullets, speed }).table() })
    const repairs = new RepairFacility({ catalogue, mover })
    const team = this.tables.team || { code: [], order: [] }
    const teamFunctions = new TeamFunctions({ catalogue, general, mover, targets, bullets, entries: team.order })
    const warnings = new Warnings({ catalogue, scenario: campaign })
    const teams = new Teams({ list: scenario.teams || [], clock, catalogue, scripts: new ScriptMachine({ code: team.code, functions: teamFunctions.table() }), entries: team.order })
    const palace = new Palace({ catalogue, bullets, house: ensure })
    const loop = new StructureLoop({ catalogue, clock, speed, production, buildable, scripts, entries: build.order, campaign: campaignID, animator, repairs })
    structures.loader = (s) => loop.load(s)
    const orders = new OrderBook({ catalogue, mover, production, repair: new StructureRepair({ catalogue }), upgrade: new StructureUpgrade(), repairs, palace, starport })
    const basic = scenario.basic
    // TimeOut in minutes of the game timer (50 ticks a second)
    const rules = new BattleRules({ clock, winFlags: basic.WinFlags, loseFlags: basic.LoseFlags, timeOut: basic.TimeOut * 60 * 50 })
    const limits = BattleBuilder.limits(basic.MapScale)
    const tactical = basic.TacticalPos
    const view = { x: tactical & 63, y: tactical >> 6, limits }
    const battle = new Battle({ landscape, houses, spice, structures, units, agents: [animations, new HouseLoop({ clock, power, campaign: campaignID, airlift }), rules, bullets, airlift, starport, repairs, palace, new Reinforcements({ list: scenario.reinforcements || [], catalogue, airlift, clock }), new Sandworms({ mover, catalogue, spice, hints: production }), teams, warnings], orders, view, clock, speed, random, strings: this.strings, loops: [loop], location })
    battle.teams = teams
    battle.warnings = warnings

    for (const c of scenario.concrete || []) {
      ensure(c.house)
      structures.create(battle, { type: c.type, house: c.house, tile: c.position })
    }
    for (const s of scenario.structures || []) {
      ensure(s.house)
      const info = catalogue.structure(s.type)
      structures.create(battle, { type: s.type, house: s.house, tile: s.position, hp: Math.round(info.hitpoints * s.hitpoints / 256) })
    }
    for (const u of scenario.units || []) {
      ensure(u.house)
      const info = catalogue.unit(u.type)
      if (units.at(u.position)) continue
      const placed = units.create(battle, { type: u.type, house: u.house, tile: u.position, facing: u.facing, hp: Math.round(info.hitpoints * u.hitpoints / 256), action: u.action })
      if (placed) placed.byScenario = true
    }
    // The single player's sides; a game of several players sets its own teams
    houses.campaignTeams()
    // As the game starts (OpenDUNE's GameLoop_Main set-up): every structure but slabs and walls clears the fog as far
    // as it sees, round its top-left tile (Structure_RemoveFog)
    for (const s of structures.all()) {
      if (s.notOnMap || BattleBuilder.NO_FOG.includes(s.type)) continue
      landscape.reveal(s.house, s.tile, catalogue.structure(s.type).fogUncoverRadius)
    }
    return battle
  }
}
