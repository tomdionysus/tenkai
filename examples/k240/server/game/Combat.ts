// Ships fighting: each ship counts down to a volley once every 23 passes and then fires each of its hardpoints in
// turn. Guns (laser, photon and plasma cannon) hit an enemy ship with a chance; the static inducer disables one; the
// warp generator and deflector protect the ship itself; over an enemy asteroid the ion cannon, disruptor, napalm orb,
// chaos bomb and vortex mine strike its surface. The aliens have their own fittings besides: troops, crawlers,
// radiation, quakes, and the large ship's engines.
//
// The target is picked as the original picks it: walking the enemy list a number of places read from the random
// generator's state, which is then moved on.

import type { AlienRaceData, Fitting, MilitaryData, Owner } from '../../common/types.ts'
import type { Random } from '../../common/Random.ts'
import type { Asteroid } from './Asteroid.ts'
import type { Ship } from './Ship.ts'
import type { SurfaceDamage } from './SurfaceDamage.ts'
import type { World } from './World.ts'

const CODES: Record<string, number> = { 'ION CANNON': 0, DISRUPTOR: 1, 'NAPALM ORB': 2, 'CHAOS BOMB': 3, 'VORTEX MINE': 4, LASER: 5, 'PHOTON CANNON': 6, 'PLASMA CANNON': 7, 'STATIC INDUCER': 8, 'WARP GENERATOR': 9, DEFLECTOR: 10 }

/** The options of {@link Combat}. */
export interface CombatOptions {
  world: World
  surface: SurfaceDamage
  race: AlienRaceData
}

export class Combat {
  declare world: World
  declare surface: SurfaceDamage
  declare race: AlienRaceData
  declare cycle: MilitaryData['combat']['fireCycle']

  /**
   * @param options
   * @param options.world
   * @param options.surface
   * @param options.race The alien race (aliens.json): its gun damages
   */
  constructor ({ world, surface, race }: CombatOptions) {
    this.world = world
    this.surface = surface
    this.race = race
    const c = world.catalogue.military.combat
    this.cycle = c.fireCycle
  }

  get random (): Random {
    return this.world.random
  }

  /** A fitting's code: the player's by name, the aliens' already a code. */
  static code (weapon: Fitting | undefined): number {
    if (weapon === null || weapon === undefined) return -1
    if (typeof weapon === 'number') return weapon
    return weapon in CODES ? CODES[weapon] : -1
  }

  /** The countdown to a ship's volley: whether it fires this pass. */
  countdown (ship: Ship): boolean {
    ship.fire = ((ship.fire - 1) << 24) >> 24
    if (ship.fire > 0) return false
    if (ship.fire === 0) return true
    if (ship.fire === this.cycle.resetAt) ship.fire = this.cycle.start
    return false
  }

  /**
   * The enemy picked: the list walked (the generator's state byte / 16) places; the byte moved on by 7, whether
   * there is an enemy or not.
   */
  pick (enemies: Ship[]): Ship | null {
    const bytes = this.random.bytes
    let n = bytes[2] >> 4
    bytes[2] = (bytes[2] + 7) & 0xff
    if (!enemies.length) return null
    if (enemies.length === 1) return enemies[0]
    let i = 0
    for (;;) {
      n--
      if (n < 0) return enemies[i]
      i++
      if (i >= enemies.length) i = 0
    }
  }

  /** A hit on a ship: halved by its deflector, made 1 by its warp shield against the aliens' guns. */
  hit (target: Ship, damage: number, byAliens: boolean): void {
    let d = damage
    if (target.deflector) d >>= 1
    if (byAliens && target.warp.on) d = 1
    target.armour -= d
    if (target.at !== null) this.world.happen({ kind: 'hit', slot: target.at, cell: target.cell, height: target.height })
    if (target.armour <= 0) {
      if (target.at !== null) this.world.happen({ kind: 'explosion', slot: target.at, cell: target.cell, height: target.height })
      // Ships fight only in space, which makes the combat
      this.world.space!.shipLost(target, true)
    }
  }

  /** A gun's damage: the player's are fixed, the aliens' their race's. */
  gunDamage (code: number, alien: boolean): number {
    if (alien) {
      const p = this.race.parameters
      return code === 5 ? p.laserDamage : code === 6 ? p.photonDamage : p.plasmaDamage
    }
    return code === 5 ? 2 : code === 6 ? 8 : 5
  }

  /**
   * A ship's volley.
   * @param ship
   * @param enemies The enemy ships it may hit
   * @param asteroid The asteroid it is over, or null in a space battle
   */
  volley (ship: Ship, enemies: Ship[], asteroid: Asteroid | null): void {
    const alien = ship.owner === 'alien'
    const overEnemy = asteroid && asteroid.colony && asteroid.owner !== 'none' && asteroid.owner !== ship.owner
    const R = this.random
    for (const weapon of ship.weapons) {
      const code = Combat.code(weapon)
      if (code < 0) continue
      switch (code) {
        case 5: case 6: case 7: {
          if (ship.at !== null && enemies.length) this.world.happen({ kind: 'shot', slot: ship.at, gun: code })
          if (R.next(10) >= 3) break
          const t = this.pick(enemies.filter((e) => e.armour > 0))
          if (t) this.hit(t, this.gunDamage(code, alien), alien)
          break
        }
        case 8: {
          if (R.next(10) !== 0) break
          const t = this.pick(enemies.filter((e) => e.armour > 0))
          if (t) {
            t.disabled = this.world.catalogue.military.combat.staticInducerDisabledPasses
            t.fire = t.disabled
          }
          break
        }
        case 9:
          ship.warp.cycles--
          if (ship.warp.cycles < 0) {
            ship.warp.on = !ship.warp.on
            ship.warp.cycles = ship.warp.on ? 2 : 1
          }
          break
        case 10:
          ship.deflector = true
          break
        case 0: case 1: case 2: case 3: case 4:
          this.surfaceWeapon(code, ship, overEnemy ? asteroid : null)
          break
        case 11: case 12: case 13: case 14: case 15:
          if (alien) this.alienFitting(code, ship, asteroid)
          break
      }
    }
  }

  /**
   * The surface weapons, over an enemy asteroid (null: not over one). The ion cannon hits 5 times in 10, the
   * disruptor, napalm orb and chaos bomb 2 in 10, drawn only over an enemy; the vortex mine 20 in 100 (the aliens' 10),
   * drawn wherever the ship is.
   */
  surfaceWeapon (code: number, ship: Ship, asteroid: Asteroid | null): void {
    const R = this.random
    const s = this.surface
    if (code === 4) {
      if (R.next(100) >= (ship.owner === 'alien' ? 10 : 20) || !asteroid) return
    } else if (!asteroid || R.next(10) >= (code === 0 ? 5 : 2)) return
    const cell = s.someBuildingCell(asteroid)
    if (!cell) return
    const [r, c] = cell
    const block: [number, number][] = [[r, c], [r + 1, c], [r + 1, c + 1], [r, c + 1]]
    switch (code) {
      case 0: s.hit(asteroid, r, c, 5, true); break
      case 1: for (const [br, bc] of block) s.hit(asteroid, br, bc, 5, true); break
      case 2: s.napalm(asteroid, r, c); break
      case 3: for (const [br, bc] of block) s.napalm(asteroid, br, bc); break
      case 4: s.vortex(asteroid, r, c); break
    }
    this.surfaceHit(asteroid, ship.owner)
  }

  /** Surface hits mount up: after enough, a random building takes a blast. */
  surfaceHit (asteroid: Asteroid, by: Owner): void {
    const colony = asteroid.colony
    if (!colony) return
    const limits = this.world.catalogue.military.combat.surfaceHitsBeforeBlast
    colony.surfaceHits++
    if (colony.surfaceHits >= (by === 'alien' ? limits.player : limits.aliens)) {
      colony.surfaceHits = 0
      const cell = this.surface.someBuildingCell(asteroid)
      if (cell) this.surface.hit(asteroid, cell[0], cell[1], 120, true)
    }
  }

  /** The aliens' own fittings. */
  alienFitting (code: number, ship: Ship, asteroid: Asteroid | null): void {
    const R = this.random
    const overPlayer = asteroid && asteroid.owner === 'player' && asteroid.colony
    switch (code) {
      case 11:
        if (overPlayer && !ship.landing) ship.landing = true
        break
      case 12:
        if (overPlayer && R.next(100) < 10) {
          const cell = this.surface.someCell(asteroid)
          if (cell) this.surface.crawler(asteroid, cell[0], cell[1])
        }
        break
      case 13:
        if (overPlayer && this.world.clock.every(4)) asteroid.radiation += 4
        break
      case 14:
        // Drawn wherever the ship is
        if (R.next(10) === 0 && overPlayer && asteroid.colony) asteroid.colony.population = Math.max(0, asteroid.colony.population - 5)
        break
      case 15:
        if (overPlayer && ship.superheat > 0) {
          ship.superheat--
          if (ship.superheat === 50) this.world.tell(asteroid.corporation, { text: 536, asteroid: asteroid.name })
          if (ship.superheat === 20) this.world.tell(asteroid.corporation, { text: 537, asteroid: asteroid.name })
          if (ship.superheat === 0) this.world.destroyAsteroid(asteroid)
        }
        break
    }
  }

  /**
   * A pass of a fight among ships: every ship not disabled counts down and fires at the other side.
   * @param ships All the ships in the fight
   * @param asteroid Where (null in space)
   */
  pass (ships: Ship[], asteroid: Asteroid | null): void {
    for (const ship of ships) this.ship(ship, ships, asteroid)
  }

  /** One ship's count down to its volley (unless disabled), and the volley at the other side among the ships. */
  ship (ship: Ship, ships: Ship[], asteroid: Asteroid | null): void {
    if (ship.armour <= 0) return
    if (ship.disabled > 0) {
      ship.disabled--
      return
    }
    if (!this.countdown(ship)) return
    const enemies = ships.filter((s) => s.owner !== ship.owner && s.armour > 0)
    this.volley(ship, enemies, asteroid)
  }
}
