// A new mission in sector K240, laid out as the original lays it out, in the order of its random draws: the
// player's first asteroid inside the sector with its C.P.U. a day from done and a transporter in orbit, the alien
// race's home (and, for the Swixarans, two cloaked outposts) with its first buildings and ships, then sixteen tries
// at more asteroids across the sector. A corporation joining the belt later starts as the first did, on an asteroid
// nobody holds.

import { Colony } from './Colony.ts'
import type { Cell, ScenarioData } from '../../common/types.ts'
import type { Asteroid } from './Asteroid.ts'
import type { Corporation } from './Corporation.ts'
import type { World } from './World.ts'

/** The options of a {@link NewGame}. */
export interface NewGameOptions {
  world: World
  scenario: ScenarioData
}

export class NewGame {
  declare world: World
  declare scenario: ScenarioData

  /**
   * @param options
   * @param options.world An empty world
   * @param options.scenario The race's scenario (scenarios.json)
   */
  constructor ({ world, scenario }: NewGameOptions) {
    this.world = world
    this.scenario = scenario
  }

  /** Where the first transporter waits over the first asteroid: [row, column]. */
  static get TRANSPORTER_CELL (): Cell { return [12, 6] }

  lay (): World {
    const world = this.world
    const belt = world.belt
    const data = world.data.belt
    const random = world.random
    const corporation = world.corporations.first!
    this.fund(corporation)

    const row = random.next(data.start.playerRegionRows)
    const home = belt.appear(data.start.playerRegionBase + row)!
    this.settle(home, corporation)
    world.current = home.slot

    const region = data.alienHomeRegions[row][random.next(8)]
    const alien = belt.appear(region)!
    this.alienColony(alien, true, this.scenario.alienStart.layouts, this.scenario.alienStart.units)
    world.alienHome = alien.slot
    const outposts = this.scenario.alienStart.outposts || []
    const regions = data.alienHomeRegions[row]
    let next = regions.indexOf(region)
    for (const o of outposts) {
      next = (next + 1) % regions.length
      const outpost = belt.appear(regions[next])
      if (!outpost || outpost.owner !== 'none') continue
      this.alienColony(outpost, false, o.layouts, o.units)
      outpost.cloakGenerator = true
      if (world.space && o.cloakUnit) world.space.alienShip(outpost, o.cloakUnit)
    }
    if (world.aliens) world.aliens.started(this.scenario)

    for (let i = 0; i < data.start.randomAsteroidTries; i++) belt.appearAtRandom(true)
    return world
  }

  /** A corporation's money, the scenario's blueprints and the function keys' buildings. */
  fund (corporation: Corporation): void {
    const rules = this.world.catalogue.rules
    const start = rules.scenarios[this.scenario.scenario] || {}
    corporation.money = start.money || this.world.data.belt.start.money
    for (const b of start.blueprints || []) corporation.blueprints.add(b)
    corporation.quickKeys = rules.quickKeys.slice()
  }

  /**
   * A corporation's first asteroid: still, its gravity field on, the start's deposits, its C.P.U. a day from done
   * and a transporter waiting over it.
   */
  settle (home: Asteroid, corporation: Corporation): void {
    const world = this.world
    home.home = true
    home.owner = 'player'
    home.corporation = corporation.seat
    home.nullifier = true
    home.learn(corporation.seat)
    home.speed = -1
    home.deposits = world.data.belt.playerStartDeposits.slice()
    world.colonise(home, 1, corporation.seat)
    corporation.home = home.slot
    if (world.space) world.space.give(home, 'TRANSPORTER', [], NewGame.TRANSPORTER_CELL)
  }

  /**
   * A corporation joining the belt under way, its start drawn as the first's: an asteroid in a region of the first's
   * (a new one where the region is empty), or else one drawn among those nobody holds. Answers its first asteroid, or
   * null when no asteroid is free (the corporation is not seated then).
   */
  join (corporation: Corporation): Asteroid | null {
    const world = this.world
    const belt = world.belt
    const start = world.data.belt.start
    const random = world.random
    let home = belt.appear(start.playerRegionBase + random.next(start.playerRegionRows))
    if (!NewGame.free(home)) {
      const free = belt.asteroids.filter((a) => NewGame.free(a) && belt.inSector(a))
      home = free.length ? free[random.next(free.length)] : null
    }
    if (!home) return null
    world.seat(corporation)
    this.fund(corporation)
    this.settle(home, corporation)
    return home
  }

  /** Whether nobody holds an asteroid. */
  static free (asteroid: Asteroid | null): boolean {
    return !!asteroid && asteroid.owner === 'none' && !asteroid.colony
  }

  /** An asteroid made the aliens': still, its own gravity field on, its first buildings and ships. */
  alienColony (asteroid: Asteroid, main: boolean, layouts: number[], units: number[]): void {
    const world = this.world
    asteroid.owner = 'alien'
    asteroid.speed = -1
    asteroid.nullifier = true
    asteroid.main = main
    const colony = asteroid.colony = new Colony({ owner: 'alien', catalogue: world.catalogue })
    const d = this.scenario.data
    colony.sleep = main ? 80 : 40
    colony.power.used = d.homePowerUse
    colony.power.stored = d.homePowerStore
    colony.air.made = d.homeAirMade
    for (const plan of layouts) this.plan(asteroid, plan)
    if (world.space) for (const code of units) world.space.alienShip(asteroid, code)
  }

  /**
   * One of the race's building plans: each of its four kinds put up if the colony has fewer than its most, or past
   * that by the race's chance unless the most is a hard cap.
   */
  plan (asteroid: Asteroid, number: number): void {
    const world = this.world
    const d = this.scenario.data
    for (const type of d.layouts[number]) {
      const kind = world.catalogue.building(type)
      if (!kind) continue
      const have = asteroid.colony!.count(type)
      // The race's layouts are of its own kinds, each with its most
      if (have >= kind.most! && (kind.onlyMost || world.random.next(100) >= d.extraBuildingChance)) continue
      const cells = asteroid.surface.findPlace(world.random, kind.cells)
      if (!cells || asteroid.colony!.buildings.length >= 100) continue
      world.putUp(asteroid, kind, cells, kind.buildTime)
    }
  }
}
