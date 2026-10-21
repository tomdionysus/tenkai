// Where a shot bursts, as the original's (OpenDUNE's Unit_Move for bullets, Map_MakeExplosion and the explosion's
// TILE_DAMAGE command, Explosion_Func_TileDamage): the burst is the bullet's explosion type plus its damage / 20 (of
// four); every unit within a tile takes the damage halved for each quarter tile away; a structure on the tile takes
// it all; and a burst whose explosion damages tiles takes the spice there down a step and leaves a crater (a new one
// of two at random, or a deeper one) on ground that craters; a spice bloom under a burst that checks for one (nearly
// all do) bursts. Shots land at once; the original flies a bullet (TODO/ACTIVE.md).

import { TileMath } from './TileMath.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { Spice } from './Spice.ts'
import type { ExplosionCommand, LandscapeInfo, UnitInfo } from './types.ts'

/** The options of {@link Impacts}. */
export interface ImpactsOptions {
  catalogue: Catalogue
  spice: Spice
  iconMap: number[]
  explosions?: ExplosionCommand[][]
}

export class Impacts {
  declare catalogue: Catalogue
  declare spice: Spice
  declare iconMap: number[]
  declare explosions: ExplosionCommand[][]

  /**
   * @param options
   * @param options.catalogue
   * @param options.spice
   * @param options.iconMap ICON.MAP's words
   * @param options.explosions The explosion types' command lists (explosions.json)
   */
  constructor ({ catalogue, spice, iconMap, explosions = [] }: ImpactsOptions) {
    this.catalogue = catalogue
    this.spice = spice
    this.iconMap = iconMap
    this.explosions = explosions
  }

  // Units within this many 16ths of a tile of a burst are hurt
  static get REACH () { return 16 }
  static get DEATH_HAND () { return 11 }
  static get FRIGATE () { return 26 }
  // The crater icon groups by the ground's craterType (1 sand, 2 rock), and the deepest crater
  static get CRATER_GROUPS (): Record<number, number> { return { 1: 2, 2: 1 } }
  static get DEEPEST () { return 4 }

  /** The explosion type a gun's shot bursts as, or -1 (no bullet, or one without an explosion). */
  burst (gun: UnitInfo): number {
    const bullet = gun.bulletType >= 0 ? this.catalogue.unit(gun.bulletType) : null
    if (!bullet || bullet.explosionType < 0) return -1
    return (bullet.explosionType + Math.floor(gun.damage / 20)) & 3
  }

  /**
   * A shot of `damage` bursting as `type` at a position (256ths of a tile), fired by the unit `origin` (its id, or 0):
   * the units near hurt (not a frigate; within twice the reach for the Death Hand's), and a computer's turning on the
   * shooter (Teams).
   */
  hit (battle: Battle, x: number, y: number, damage: number, type: number, origin = 0): void {
    const reach = type === Impacts.DEATH_HAND ? Impacts.REACH * 2 : Impacts.REACH
    const shooter = origin ? battle.units.get(origin) : null
    for (const u of battle.units.all()) {
      if (u.inside || u.hp <= 0) continue
      const d = TileMath.distance(x, y, u.x, u.y) >> 4
      if (d >= reach) continue
      if (u.type !== Impacts.FRIGATE) battle.units.damage(battle, u, damage >> (d >> 2))
      if (shooter && battle.teams) battle.teams.provoked(battle, u, shooter)
    }
    const tile = ((y >> 8) << 6) | (x >> 8)
    const s = battle.structures.at(tile)
    if (s) {
      s.hp -= damage
      if (battle.warnings) battle.warnings.structureHit(battle, s)
      if (s.hp <= 0) battle.structures.destroy(battle, s)
    }
    const commands = type >= 0 ? this.explosions[type] || [] : []
    // A spice bloom under the burst bursts (the explosion's BLOOM_EXPLOSION: OpenDUNE's Explosion_Func_BloomExplosion)
    if (commands.some((c) => c[0] === 'BLOOM_EXPLOSION') && battle.units.burst(battle, tile)) return
    if (commands.some((c) => c[0] === 'TILE_DAMAGE')) this.damageTile(battle, tile)
  }

  /** The ground hit: spice down a step and a crater, where the ground craters and nothing stands. */
  damageTile (battle: Battle, tile: number): void {
    const land = battle.landscape
    if (battle.structures.at(tile)) return
    const ground: Partial<LandscapeInfo> = land.table[land.kind(tile)] || {}
    const crater = ground.craterType || 0
    if (!crater) return
    // A spice bloom hit bursts (OpenDUNE's Explosion_Func_TileDamage), no crater
    if (battle.units.burst(battle, tile)) return
    const m = this.iconMap
    const first = m[m[Impacts.CRATER_GROUPS[crater]]] & 0x1ff
    const over = land.overlays[tile]
    let k: number

    if (over !== undefined && over >= first && over < first + Impacts.DEEPEST + 2) {
      k = over - first
      if (k < Impacts.DEEPEST) k += 2
    } else k = battle.random.next() & 1
    this.spice.take(land, tile)
    land.overlay(tile, first + k)
  }
}
