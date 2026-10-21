// The shots in flight, as the original's bullets (OpenDUNE's Unit_CreateBullet and Unit_Move for bullets): a gun's
// shot is a bullet that flies to where it was aimed and bursts there. Missiles (the launcher's rocket, the rocket
// turret's, the deviator's gas, a trooper's, the palace's Death Hand) start from the gun, an inaccurate one aimed at a
// random place round the target (Tile_MoveByRandom by its distance / 256 + 8, or now and then a random byte + 8),
// and steer at it while their fuse (the missile's fireDistance, doubled at an aircraft) burns; one reaching its mark
// with the fuse out bursts. A bullet starts a little ahead of the gun and bursts on reaching its mark, or on hitting
// a wall, a structure (not its own house's, fired from a structure) or a mountain. The sonic blast flies its fuse's
// length hurting whatever is on each tile it crosses (a quarter of what it has left, + 1; not a unit protected from
// it), weakening as it goes. Bursts: on open sand, a missile that bursts so bursts as sand; the deviator's gas turns
// the units near it (Units.deviate); the Death Hand bursts at 17 places round its mark; the rest burst as their
// explosion type plus a step for each 20 of damage. All fly every movement tick (2 game ticks) at full speed, the
// game speed not counting (they are in the air).

import { MapGrid } from './MapGrid.ts'
import { TileMath } from './TileMath.ts'
import { FixedPoint } from './FixedPoint.ts'
import { UnitFlags } from './UnitFlags.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameClock } from './GameClock.ts'
import type { Impacts } from './Impacts.ts'
import type { Unit } from './Unit.ts'
import type { Position } from './types.ts'

/**
 * A shot in flight: its id, type, house, where it is and where it is going (256ths of a tile), its damage, its fuse,
 * whether a structure fired it and which unit did (or 0), its last distance to its mark, the aircraft it chases, its
 * facing and its step a movement tick.
 */
export interface Bullet {
  id: number
  type: number
  house: number
  x: number
  y: number
  toX: number
  toY: number
  damage: number
  fuse: number
  fromStructure: boolean
  origin: number
  last: number
  air?: number
  facing: number
  step: number
}

/** A shot fired: see {@link Bullets#fire}. */
export interface Shot {
  type: number
  house: number
  from: Position
  to: Position
  damage: number
  target?: Unit | null
  fromStructure?: boolean
  origin?: number
}

/** The shots as saved: a last distance of Infinity as null. */
export interface BulletsSnapshot {
  flying: (Omit<Bullet, 'last'> & { last: number | null })[]
  next: number
  nextMove: number
}

/** The options of {@link Bullets}. */
export interface BulletsOptions {
  catalogue: Catalogue
  clock: GameClock
  impacts: Impacts
}

export class Bullets {
  declare key: 'bullets'
  declare catalogue: Catalogue
  declare clock: GameClock
  declare impacts: Impacts
  declare flying: Bullet[]
  declare next: number
  declare nextMove: number

  /**
   * @param options
   * @param options.catalogue
   * @param options.clock
   * @param options.impacts Where a burst does its damage
   */
  constructor ({ catalogue, clock, impacts }: BulletsOptions) {
    this.key = 'bullets'
    this.catalogue = catalogue
    this.clock = clock
    this.impacts = impacts
    this.flying = []
    this.next = 1
    this.nextMove = 0
  }

  // Bullet types
  static get DEATH_HAND () { return 18 }
  static get ROCKET () { return 19 }
  static get TURRET_MISSILE () { return 20 }
  static get DEVIATOR () { return 21 }
  static get TROOPER_MISSILE () { return 22 }
  static get BULLET () { return 23 }
  static get SONIC () { return 24 }
  static get MISSILES (): number[] { return [18, 19, 20, 21, 22] }
  static get MOVEMENT () { return 2 }
  static get WINGED () { return 4 }
  // Explosions and kinds of ground the bursts care about
  static get SAND_BURST () { return 8 }
  static get DEATH_HAND_EXPLOSION () { return 11 }
  static get SAND () { return 0 }
  static get WALL () { return 11 }
  static get STRUCTURE () { return 12 }
  static get MOUNTAIN () { return 6 }
  // The deviator's reach (16ths of a tile), and the Death Hand's 17 bursts round its mark
  static get DEVIATE_REACH () { return 32 }
  static get DEATH_HAND_X (): number[] { return [0, 0, 200, 256, 200, 0, -200, -256, -200, 0, 400, 512, 400, 0, -400, -512, -400] }
  static get DEATH_HAND_Y (): number[] { return [0, -256, -200, 0, 200, 256, 200, 0, -200, -512, -400, 0, 400, 512, 400, 0, -400] }

  /**
   * A shot fired: a bullet of a type for a house from a position (256ths of a tile) at a target position, with its
   * damage; `target` the unit aimed at (for a missile's fuse), `fromStructure` the house's structure that fired it,
   * `origin` the unit that fired it (its id, or 0).
   */
  fire (battle: Battle, { type, house, from, to, damage, target = null, fromStructure = false, origin = 0 }: Shot): Bullet {
    const info = this.catalogue.unit(type)
    // Its facing and step are set below
    const b = { id: this.next++, type, house, x: from.x, y: from.y, toX: to.x, toY: to.y, damage, fuse: 0, fromStructure, origin, last: Infinity } as Bullet
    if (Bullets.MISSILES.includes(type)) {
      if (UnitFlags.has(info, 'notAccurate')) {
        const r = battle.random.next()
        const reach = (r & 0xf) !== 0 ? Math.floor(TileMath.distance(from.x, from.y, to.x, to.y) / 256) + 8 : battle.random.next() + 8
        const off = this.scatter(battle, reach)
        b.toX = to.x + off[0]
        b.toY = to.y + off[1]
      }
      b.fuse = info.fireDistance & 0xff
      if (target && this.catalogue.unit(target.type).movementType === Bullets.WINGED) {
        b.fuse <<= 1
        b.air = target.id
      }
    } else {
      const facing = TileMath.direction(from.x, from.y, to.x, to.y)
      const up = TileMath.moveBy(from.x, from.y, 0, 32)
      ;[b.x, b.y] = TileMath.moveBy(up[0], up[1], facing, 128)
      if (type === Bullets.SONIC) b.fuse = info.fireDistance & 0xff
    }
    b.facing = TileMath.direction(b.x, b.y, b.toX, b.toY)
    const speed = FixedPoint.mul(info.movingSpeedFactor, 255)
    b.step = Math.max(1, speed >> 4) * 16
    this.flying.push(b)
    return b
  }

  /** Tile_MoveByRandom's offset: a random byte halved until within the distance, in a random direction, by 16ths. */
  scatter (battle: Battle, distance: number): [number, number] {
    let d = battle.random.next()
    while (d > distance) d >>= 1
    const facing = battle.random.next()
    const a = facing * Math.PI / 128
    return [Math.trunc(Math.round(Math.sin(a) * 128) * d / 128) * 16, -Math.trunc(Math.round(Math.cos(a) * 128) * d / 128) * 16]
  }

  tick (battle: Battle): void {
    for (const t of this.clock.ticks()) {
      if (this.nextMove > t) continue
      this.nextMove = t + Bullets.MOVEMENT
      for (const b of this.flying.slice()) this.move(battle, b)
    }
  }

  /** One movement tick of a bullet. */
  move (battle: Battle, b: Bullet): void {
    if (b.fuse > 0) {
      // A missile steers at its mark (at an aircraft it chases) while its fuse burns
      if (Bullets.MISSILES.includes(b.type)) {
        const air = b.air ? battle.units.get(b.air) : null
        if (air) {
          b.toX = air.x
          b.toY = air.y
        }
        b.facing = TileMath.direction(b.x, b.y, b.toX, b.toY)
      }
      b.fuse--
    }
    // A step no further than its mark and a little (OpenDUNE's Unit_MovementTick), so it bursts on it
    const step = Math.min(b.step, TileMath.distance(b.x, b.y, b.toX, b.toY) + 16)
    const [x, y] = TileMath.moveBy(b.x, b.y, b.facing, step)
    if (!MapGrid.inside(x >> 8, y >> 8)) return this.remove(b)
    b.x = x
    b.y = y
    const tile = MapGrid.pack(x >> 8, y >> 8)
    if (b.type === Bullets.SONIC) return this.sonic(battle, b, tile)
    if (b.type === Bullets.BULLET) {
      const kind = battle.landscape.kind(tile)
      const s = battle.structures.at(tile)
      const own = b.fromStructure && ((s && s.house === b.house) || (kind === Bullets.WALL && battle.landscape.owner(tile) === b.house))
      if (!own && (s || kind === Bullets.WALL || kind === Bullets.MOUNTAIN)) return this.burst(battle, b)
    }
    const d = TileMath.distance(x, y, b.toX, b.toY)
    const arrived = b.last < d || d < 16
    b.last = d
    if (arrived && (b.fuse === 0 || b.type === Bullets.TURRET_MISSILE)) this.burst(battle, b)
  }

  /** The sonic blast over a tile: what is there hurt, the blast weaker; gone when spent or its fuse is out. */
  sonic (battle: Battle, b: Bullet, tile: number): void {
    const damage = (b.damage >> 2) + 1
    const u = battle.units.at(tile)
    if (u) {
      if (!UnitFlags.has(this.catalogue.unit(u.type), 'sonicProtection')) battle.units.damage(battle, u, damage)
    } else {
      const s = battle.structures.at(tile)
      if (s) {
        s.hp -= damage
        if (battle.warnings) battle.warnings.structureHit(battle, s)
        if (s.hp <= 0) battle.structures.destroy(battle, s)
      }
    }
    if (--b.damage <= 0 || b.fuse === 0) this.remove(b)
  }

  /** A bullet bursting where it is. */
  burst (battle: Battle, b: Bullet): void {
    this.remove(b)
    const info = this.catalogue.unit(b.type)
    if (b.type === Bullets.DEATH_HAND) {
      for (let i = 0; i < Bullets.DEATH_HAND_X.length; i++) {
        const x = b.x + Bullets.DEATH_HAND_X[i]
        const y = b.y + Bullets.DEATH_HAND_Y[i]
        if (MapGrid.inside(x >> 8, y >> 8)) this.explode(battle, info.explosionType, x, y, 200, b.origin)
      }
      return
    }
    if (info.explosionType < 0) return
    const tile = MapGrid.pack(b.x >> 8, b.y >> 8)
    if (UnitFlags.has(info, 'impactOnSand') && !battle.units.at(tile) && !battle.structures.at(tile) && battle.landscape.kind(tile) === Bullets.SAND) {
      return this.explode(battle, Bullets.SAND_BURST, b.x, b.y, b.damage, b.origin)
    }
    if (b.type === Bullets.DEVIATOR) {
      battle.emit({ name: 'explosion', data: { type: info.explosionType, x: b.x, y: b.y } })
      for (const u of battle.units.all()) {
        if (u.inside || TileMath.distance(b.x, b.y, u.x, u.y) / 16 >= Bullets.DEVIATE_REACH) continue
        battle.units.deviate(battle, u, b.house)
      }
      return
    }
    this.explode(battle, (info.explosionType + Math.floor(b.damage / 20)) & 3, b.x, b.y, b.damage, b.origin)
  }

  /**
   * Eight Death Hand explosions (OpenDUNE's Script_Unit_ExplosionMultiple: a Devastator going up): one where it is
   * (25-50 damage) and seven at random places within `reach` (75-150 each).
   */
  explosionMultiple (battle: Battle, x: number, y: number, reach: number): void {
    const range = (lo: number, hi: number): number => lo + battle.random.next() % (hi - lo + 1)
    this.explode(battle, Bullets.DEATH_HAND_EXPLOSION, x, y, range(25, 50))
    for (let i = 0; i < 7; i++) {
      const [ox, oy] = this.scatter(battle, reach)
      if (MapGrid.inside((x + ox) >> 8, (y + oy) >> 8)) this.explode(battle, Bullets.DEATH_HAND_EXPLOSION, x + ox, y + oy, range(75, 150))
    }
  }

  /** An explosion of a type with its damage (fired by the unit `origin`), for the pages to show. */
  explode (battle: Battle, type: number, x: number, y: number, damage: number, origin = 0): void {
    this.impacts.hit(battle, x, y, damage, type, origin)
    battle.emit({ name: 'explosion', data: { type, x, y } })
  }

  remove (b: Bullet): void {
    const i = this.flying.indexOf(b)
    if (i >= 0) this.flying.splice(i, 1)
  }

  snapshot (): BulletsSnapshot {
    return { flying: this.flying.map((b) => Object.assign({}, b, { last: b.last === Infinity ? null : b.last })), next: this.next, nextMove: this.nextMove }
  }

  restore (s: Partial<BulletsSnapshot>): void {

    this.flying = (s.flying || []).map((b) => Object.assign({}, b, { last: b.last === null ? Infinity : b.last }))
    this.next = s.next || 1
    this.nextMove = s.nextMove || 0
  }
}
