// Missiles: launched from a colony's silos at the asteroid its launch window chose, flying a step a quarter day
// toward it, then landing or going astray by the accuracy the distance gave them, perhaps shot down by the target's
// anti-missile pods, and doing what their warhead does: blasts, napalm and hellfire, the nuclear flash, the virus,
// stasis, the vortex, the mega warhead that breaks the whole asteroid.

import { Course } from './Course.ts'
import { Belt } from './Belt.ts'
import type { Cell, MilitaryData, Owner } from '../../common/types.ts'
import type { Random } from '../../common/Random.ts'
import type { Asteroid } from './Asteroid.ts'
import type { SurfaceDamage } from './SurfaceDamage.ts'
import type { World } from './World.ts'

const AREA: [number, number][] = []
for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) AREA.push([dr, dc])
const SQUARE: [number, number][] = []
for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) SQUARE.push([dr, dc])

/** Where a missile flies: an asteroid (its slot) or the comet. */
export type MissileTarget = number | 'comet'

/** A missile in flight. */
export interface FlyingMissile {
  id: number
  owner: Owner
  /** The seat of the corporation that launched it (0 the aliens'). */
  corporation: number
  /** Its warhead's name. */
  warhead: string
  x: number
  y: number
  target: MissileTarget
  targetName: string
  /** The target asteroid's number when it was launched (null for the comet). */
  number: number | null
  accuracy: number
  /** The slot it was launched from. */
  from: number
  facing?: number
}

/** A warhead falling on a surface. */
export interface FallingWarhead {
  id: number
  slot: number
  cell: Cell
  height: number
  warhead: string
  owner: Owner
}

/** The missiles as saved. */
export interface MissilesSave {
  flying: FlyingMissile[]
  falling: FallingWarhead[]
}

/** The options of {@link Missiles}. */
export interface MissilesOptions {
  world: World
  surface: SurfaceDamage
}

export class Missiles {
  declare world: World
  declare surface: SurfaceDamage
  declare rules: MilitaryData['missileRules']
  /** In flight. */
  declare flying: FlyingMissile[]
  /** Warheads falling on a surface. */
  declare falling: FallingWarhead[]

  /**
   * @param options
   * @param options.world
   * @param options.surface
   */
  constructor ({ world, surface }: MissilesOptions) {
    this.world = world
    this.surface = surface
    this.rules = world.catalogue.military.missileRules
    /** In flight: { id, owner, corporation (a seat), warhead (name), x, y, target (slot or 'comet'), targetName, accuracy, from } */
    this.flying = []
    /** Warheads falling on a surface: { id, slot, cell, height, warhead, owner } */
    this.falling = []
  }

  get random (): Random {
    return this.world.random
  }

  /**
   * A silo's day: when missiles wait in the colony's launch queue, 70 in 100 one of them goes, the first kind
   * queued.
   */
  siloDay (asteroid: Asteroid, owner: Owner = 'player'): void {
    const colony = asteroid.colony
    if (!colony || colony.missileTarget === null || colony.missileTarget === undefined) return
    if (owner === 'player' && !colony.firing) return
    // Never at another corporation's asteroid (one founded there since it was chosen)
    const t = this.world.asteroid(colony.missileTarget)
    if (owner === 'player' && t && t.rivalOf(asteroid.corporation)) {
      colony.firing = false
      return
    }
    const i = colony.launchQueue.findIndex((n) => n > 0)
    if (i < 0) {
      colony.firing = false
      return
    }
    if (this.random.next(100) >= this.rules.launchChancePerSiloPerDay) return
    colony.launchQueue[i]--
    this.launch(asteroid, this.world.catalogue.missiles[i].name, colony.missileTarget, owner)
  }

  /** A missile away from an asteroid toward a target asteroid (a slot) or the comet. */
  launch (from: Asteroid, warhead: string, target: MissileTarget, owner: Owner): void {
    let tx: number
    let ty: number
    if (target === 'comet') {
      const c = this.world.events && this.world.events.cometAt
      if (!c) return
      tx = c.x
      ty = c.y
    } else {
      const t = this.world.asteroid(target)
      if (!t) return
      tx = t.x
      ty = t.y
    }
    const a = this.rules.accuracy
    const d = Math.max(a.minDistance, Math.min(a.maxDistance, Belt.distance(from.x, from.y, tx, ty)))
    const t = target === 'comet' ? null : this.world.asteroid(target)
    this.world.happen({ kind: 'launch', slot: from.slot })
    this.flying.push({ id: this.world.id(), owner, corporation: from.corporation, warhead, x: from.x, y: from.y, target, targetName: t ? t.name : 'COMET', number: t ? t.number : null, accuracy: (a.maxDistance - d) >> 1, from: from.slot })
    if (owner === 'alien' && this.world.space) this.world.space.inbound(target)
  }

  /** A quarter day: each missile (of a side, or all) a step on. */
  quarter (owner: Owner | null = null): void {
    for (const m of this.flying.slice()) {
      if (owner && m.owner !== owner) continue
      let tx: number
      let ty: number
      if (m.target === 'comet') {
        const c = this.world.events && this.world.events.cometAt
        if (!c) {
          this.drop(m)
          continue
        }
        tx = c.x
        ty = c.y
      } else {
        const t = this.world.asteroid(m.target)
        if (!t || t.number !== m.number || (m.owner === 'player' && !t.knownBy(m.corporation) && this.world.raceNumber !== 4)) {
          this.drop(m)
          continue
        }
        tx = t.x
        ty = t.y
      }
      const next = Course.step(m.x, m.y, tx, ty)
      m.facing = Course.facing(next.x - m.x, next.y - m.y)
      m.x = next.x
      m.y = next.y
      const within = m.target === 'comet' ? this.world.catalogue.military.missileRules.cometWithin : this.rules.arriveWithin
      if (Course.near(m.x, m.y, tx, ty, within)) this.arrive(m)
    }
  }

  drop (m: FlyingMissile): void {
    const i = this.flying.indexOf(m)
    if (i >= 0) this.flying.splice(i, 1)
  }

  /** A missile at its target: lost by its accuracy, perhaps shot down, else its warhead falls. */
  arrive (m: FlyingMissile): void {
    this.drop(m)
    const R = this.random
    if (R.next(100) >= m.accuracy) return
    if (m.target === 'comet') {
      if (this.rules.cometKilledBy.includes(m.warhead) && this.world.events) this.world.events.cometAt = null
      return
    }
    const a = this.world.asteroid(m.target)
    if (!a) return
    if (m.owner === 'player' && a.owner === 'alien' && this.world.aliens && this.world.aliens.repels(a)) return
    if (m.warhead !== 'ANTI-VIRUS' && this.shotDown(a, m.owner)) return
    const cell: Cell | null = ['SCATTER', 'ANTI-VIRUS'].includes(m.warhead) ? [16, 8] : (this.surface.someBuildingCell(a) || this.surface.someCell(a))
    if (!cell) return
    this.falling.push({ id: this.world.id(), slot: a.slot, cell, height: this.rules.warheadAltitude, warhead: m.warhead, owner: m.owner })
  }

  /** The target's anti-missile pods: a chance of shooting it down, by how many there are. */
  shotDown (asteroid: Asteroid, owner: Owner): boolean {
    const colony = asteroid.colony
    if (!colony) return false
    const am = this.rules.antiMissile
    let pods: number
    let chance: number
    if (owner === 'player') {
      // An asteroid of the aliens' means the aliens are in the belt
      pods = asteroid.owner === 'alien' ? this.world.aliens!.pods(asteroid) : 0
      chance = am.playerMissileBase + am.playerMissilePerPod * (pods - 1)
    } else {
      if (colony.shortfall >= am.podsStopAtShortfall) return false
      pods = colony.countOf('ANTI-MISSILE POD')
      chance = am.alienMissileBase + am.alienMissilePerPod * (pods - 1)
    }
    if (pods <= 0) return false
    colony.podFlashes += 2 * pods
    return this.random.next(100) <= Math.min(chance, am.cap)
  }

  /** A pass: the warheads falling come down. */
  pass (): void {
    for (const w of this.falling.slice()) {
      w.height -= this.rules.fallPerPass
      if (w.height > 0) continue
      this.falling.splice(this.falling.indexOf(w), 1)
      const a = this.world.asteroid(w.slot)
      if (a) this.strike(a, w.cell, w.warhead, w.owner)
    }
  }

  /** A warhead's effect on an asteroid at a cell. */
  strike (a: Asteroid, [row, column]: Cell, warhead: string, owner: Owner): void {
    const s = this.surface
    this.world.happen({ kind: 'warhead', slot: a.slot, cell: [row, column] })
    if (owner === 'alien' && this.world.aliens && this.world.aliens.ownWarhead(a, warhead)) return
    switch (warhead) {
      case 'EXPLOSIVE':
        for (const [dr, dc] of [[0, 0], [1, 0], [1, 1], [0, 1]]) s.hit(a, row + dr, column + dc, 10)
        break
      case 'AREA EXPLOSIVE.':
      case 'AREA EXPLOSIVE':
        for (const [dr, dc] of AREA) s.hit(a, row + dr, column + dc, 10)
        break
      case 'NAPALM':
        for (const [dr, dc] of AREA) s.napalm(a, row + dr, column + dc)
        break
      case 'HELLFIRE':
        for (const [dr, dc] of SQUARE) s.napalm(a, row + dr, column + dc, true)
        break
      case 'NUCLEAR': {
        const damage = a.owner === 'alien' && this.world.raceNumber === 5 ? 10 : 7
        if (a.colony) for (const b of a.colony.buildings.slice()) s.hit(a, b.cells[0][0], b.cells[0][1], damage)
        if (this.world.space) this.world.space.nuclear(a)
        if (a.radiation < 7) a.radiation += 7
        this.world.flash(a)
        break
      }
      case 'SCATTER':
        for (let i = 0; i < 25; i++) {
          const cell = s.someBuildingCell(a)
          if (cell) s.hit(a, cell[0], cell[1], 10)
        }
        break
      case 'VIRUS':
        if (a.owner === 'alien' && this.world.raceNumber === 3) {
          // An asteroid of the aliens' means the aliens are in the belt
          const aliens = this.world.aliens!
          if (aliens.virusUsed) {
            for (const [dr, dc] of [[0, 0], [1, 0], [1, 1], [0, 1]]) s.hit(a, row + dr, column + dc, 10)
            break
          }
          aliens.virusUsed = true
        }
        a.virusCells = a.virusCells || []
        for (const [dr, dc] of SQUARE) {
          const r = row + dr
          const c = column + dc
          if (a.surface.isSpace(r, c)) continue
          s.hit(a, r, c, this.rules.virusDamage)
          a.virusCells.push([r, c])
        }
        a.virus = true
        break
      case 'MEGA':
        this.world.destroyAsteroid(a)
        break
      case 'STASIS':
        a.stasis = true
        break
      case 'VORTEX':
        s.vortex(a, row, column)
        break
      case 'ANTI-VIRUS':
        if (a.virusCells && a.virusCells.length) a.neutralised = true
        if (a.radiation > 0) a.radiation--
        break
    }
  }

  /** An asteroid gone: missiles bound for it are lost, warheads on it with it. */
  clear (slot: number): void {
    this.falling = this.falling.filter((w) => w.slot !== slot)
  }

  save (): MissilesSave {
    return { flying: this.flying, falling: this.falling }
  }

  load (saved: MissilesSave): void {
    this.flying = saved.flying
    this.falling = saved.falling
    // Saved before the seats: the one player's missiles are the first seat's
    for (const m of this.flying) if (m.owner === 'player' && !m.corporation) m.corporation = 1
  }
}
