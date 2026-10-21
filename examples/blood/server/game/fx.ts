// Blood's effects (fx.cpp, gib.cpp, callback.cpp): short-lived sprites of the original's gFXData table (BLOOD.EXE),
// each with its sequence, tile, gravity, drag and life, and the callbacks some of them run on reaching the floor;
// the blood spurts and the gibs (GibSprite: a gibList entry's effects and things). Every random draw is where the
// original makes it, in its order (fidelity/randlog.ts logs the original's), so the two stay in step.
import { mulscale } from '../../common/engine.ts'
import { STAT, CMD, SPRITE } from './triggers.ts'
import { airDrag, getZRange, floorBounce } from './physics.ts'
import type { FxData, GibFx, GibList } from '../../formats/exe.ts'
import type Game from './Game.ts'
import type Level from './Level.ts'
import type Random from './random.ts'
import type { LevelSprite } from './types.ts'

/** A place, or a speed, a gib is thrown from or with */
export interface Vec3 {
  x: number
  y: number
  z: number
}

/** gFXData's effects by what they are (Blood's FX_ numbers) */
export const FX = { puff: 7, bloodChunk: 13, fireSpark: 14, blood: 27, bloodSplat: 36, bloodDrop: 48 } as const
/** Blood's CALLBACK_IDs that effects use */
export const CALLBACK = { remove: 1, bloodSpurt: 6, dynPuff: 8, bloodBits: 14, sleeve: 16 } as const

/** Blood's FindSector: the sector holding a point, its own first, then its neighbours, then any */
export function findSector (level: Level, x: number, y: number, z: number, sectnum: number): number {
  const engine = level.engine
  const fits = (s: number): boolean => engine.inside(x, y, s) === 1 && z >= engine.getceilzofslope(s, x, y) && z <= engine.getflorzofslope(s, x, y)
  if (sectnum >= 0 && fits(sectnum)) return sectnum
  if (sectnum >= 0) {
    const sec = level.sectors[sectnum]
    for (let w = sec.wallptr; w < sec.wallptr + sec.wallnum; w++) {
      const n = level.walls[w].nextsector
      if (n >= 0 && fits(n)) return n
    }
  }
  for (let s = 0; s < level.sectors.length; s++) if (fits(s)) return s
  return -1
}

export default class Effects {
  declare game: Game
  declare level: Level
  declare data: FxData[]
  declare gibs: GibList[]
  declare list: LevelSprite[]
  /** The effects posted free and not yet gone */
  declare pending?: number

  constructor (game: Game) {
    this.game = game
    this.level = game.level
    this.data = game.res.tables.fxData
    this.gibs = game.res.tables.gibList
    this.list = [] // the effects' sprites, newest last
  }

  get random (): Random { return this.game.random }

  /** Blood's CFX::fxSpawn: an effect at a place, living `duration` clock ticks (0: its own, or its sequence's) */
  /**
   * The bubbles of Blood's PlayerBubble and EnemyBubble callbacks (BLOOD.EXE 0x74640, 0x748..): `n` bubbles (effects
   * 23-25) about the sprite's body, at a height in it, with its speed give or take
   */
  bubbles (s: LevelSprite, n: number): void {
    const game = this.game, R = this.random, level = this.level, trig = level.trig
    const { top, bottom } = level.extents(s)
    const t = game.res.tiles[s.picnum] || { w: 0 }
    for (let i = 0; i < n; i++) {
      const nDist = (s.xrepeat * (t.w >> 1)) >> 2
      const a = R.Random(2048)
      const x = s.x + Math.floor(nDist * trig.Cos(a) / 2 ** 30), y = s.y + Math.floor(nDist * trig.Sin(a) / 2 ** 30)
      const z = bottom - R.Random(bottom - top)
      const f = this.spawn(23 + R.Random(3), s.sectnum, x, y, z, 0)
      if (f) {
        f.xvel = s.xvel + R.Random2(0x1aaaa)
        f.yvel = s.yvel + R.Random2(0x1aaaa)
        f.zvel = s.zvel + R.Random2(0x1aaaa)
      }
    }
  }

  spawn (nFx: number, sectnum: number, x: number, y: number, z: number, duration = 0): LevelSprite | null {
    const level = this.level, game = this.game, R = this.random
    if (sectnum < 0 || nFx < 0 || nFx >= this.data.length) return null
    // (FindSector only tests the place: the effect is put in the sector it was given, BLOOD.EXE 0x72ccc, even where
    // the place is in another; a bubble above the water's surface is so gone in its first frame)
    if (findSector(level, x, y, z, sectnum) < 0) return null
    const sect = sectnum
    // At most 512 (Blood's gStatCount of its effects, those posted free among them): the oldest not already going
    // makes way (BLOOD.EXE 0x72c62)
    if (this.list.length + (this.pending || 0) >= 512) {
      if (!this.list.length) return null
      this.remove(this.list[0])
    }
    const d = this.data[nFx]
    const s = level.spawn(sect, x, y, z, STAT.fx, { type: nFx, picnum: d.picnum, cstat: 128 | d.cstat, shade: d.shade, pal: d.pal, clipdist: 32, filler: d.detail, xrepeat: d.xrepeat || 64, yrepeat: d.yrepeat || 64 })
    if ((d.flags & 1) && R.rand() < 0x4000) s.cstat ^= 4
    if ((d.flags & 2) && R.rand() < 0x4000) s.cstat ^= 8
    if (d.seq) game.seqs.spawn(s, d.seq)
    if (!duration) duration = d.duration
    if (duration) game.triggers.post(s.index, SPRITE, duration + R.Random2(duration >> 1), CMD.callback, () => this.removeNow(s))
    this.list.push(s)
    return s
  }

  /**
   * Blood's CFX::fxFree: the effect's sequence goes now, the effect posted free (actPostSprite): at the frame's end
   * its events are killed and it goes (actPostProcess), after what the frame posted (BLOOD000's queue at tick 324)
   */
  remove (s: LevelSprite): void {
    if (s.statnum !== STAT.fx || (s.flags & 32)) return
    const i = this.list.indexOf(s)
    if (i >= 0) this.list.splice(i, 1)
    this.game.seqs.kill(s)
    s.flags |= 32
    this.pending = (this.pending || 0) + 1
    const posted = s.posted = (s.posted || 0) + 1
    this.game.postSprite(() => {
      if (s.posted !== posted) return
      this.pending = (this.pending || 0) - 1
      this.game.triggers.kill(s.index, SPRITE)
      this.level.remove(s)
    })
  }

  /**
   * Blood's Remove callback (gCallback[1], BLOOD.EXE 0x73c18), as an effect's time runs out: unlike fxFree, at
   * once: its events killed (in the middle of evProcess, so the queue's heap is as Blood's: BLOOD001 at tick 1959),
   * its sequence, and the sprite
   */
  removeNow (s: LevelSprite): void {
    if (s.statnum !== STAT.fx) return
    const i = this.list.indexOf(s)
    if (i >= 0) this.list.splice(i, 1)
    this.game.triggers.kill(s.index, SPRITE)
    this.game.seqs.kill(s)
    // (one posted free already: deleted now, so no longer counted then)
    if (s.flags & 32) this.pending = (this.pending || 0) - 1
    s.posted = (s.posted || 0) + 1
    this.level.remove(s)
  }

  /** Blood's CFX::fxProcess, each frame: drag, the move, the sector, the floor and ceiling, gravity */
  process (): void {
    const level = this.level, engine = level.engine
    for (const s of this.list.slice()) {
      if (s.statnum !== STAT.fx) { this.list.splice(this.list.indexOf(s), 1); continue }
      const d = this.data[s.type]
      airDrag(level, s, d.drag)
      if (s.xvel) s.x += s.xvel >> 12
      if (s.yvel) s.y += s.yvel >> 12
      if (s.zvel) s.z += s.zvel >> 8
      let sect = s.sectnum
      if (s.xvel || (s.yvel && s.z >= level.sectors[s.sectnum].floorz)) {
        sect = engine.updatesector(s.x, s.y, sect)
        if (sect < 0) { this.remove(s); continue }
        if (engine.getflorzofslope(s.sectnum, s.x, s.y) <= s.z) { this.floor(s, d); continue }
        if (sect !== s.sectnum) { s.sectnum = sect; level.touched() }
      }
      if (s.xvel || s.yvel || s.zvel) {
        const cz = engine.getceilzofslope(sect, s.x, s.y), fz = engine.getflorzofslope(sect, s.x, s.y)
        if (cz > s.z && !(level.sectors[sect].ceilingstat & 1)) { this.remove(s); continue }
        if (fz < s.z) { this.floor(s, d); continue }
      }
      s.zvel += d.gravity
    }
  }

  /** An effect reaching the floor: its callback, or gone */
  floor (s: LevelSprite, d: FxData): void {
    if (d.callback === CALLBACK.bloodBits) this.bloodBits(s)
    else if (d.callback === CALLBACK.sleeve) this.bouncingSleeve(s)
    else this.remove(s)
  }

  /**
   * Blood's fxBouncingSleeve (BLOOD.EXE 0x74e58): a spent shell or casing at the floor is put on it and bounces
   * (0x9000 of its fall kept) with a clink (the tommy gun's brass a draw more first), till it is too slow and lies
   * still (sleeveStopBouncing: effect 51, the lying tile, at a tenth of its size)
   */
  bouncingSleeve (s: LevelSprite): void {
    const level = this.level, R = this.random, game = this.game
    const zr = getZRange(level, s, s.clipdist)
    const { bottom } = level.extents(s)
    s.z += zr.florz - bottom
    const vf = level.velFloor ? level.velFloor[s.sectnum] || 0 : 0
    const v = { x: s.xvel, y: s.yvel, z: s.zvel - vf }
    if (v.z <= 0) { if (s.zvel === 0) this.sleeveStop(s); return }
    floorBounce(level, v, s.sectnum, 0x9000)
    s.xvel = v.x; s.yvel = v.y; s.zvel = v.z
    if (vf === 0 && Math.abs(s.zvel) < 0x20000) { this.sleeveStop(s); return }
    if (s.type >= 37 && s.type <= 39) { R.Random(3); game.sound(s, 608 + R.Random(2)) } else game.sound(s, [610, 612][R.Random(2)])
  }

  sleeveStop (s: LevelSprite): void {
    s.xvel = s.yvel = s.zvel = 0
    this.game.seqs.kill(s)
    if (s.type >= 37 && s.type <= 39) s.picnum = 2465
    else if (s.type >= 40 && s.type <= 42) s.picnum = 2464
    s.type = 51
    s.xrepeat = s.yrepeat = 10
  }

  /** Blood's fxBloodBits: a drop of blood landing, a splash and maybe a stain on the floor */
  bloodBits (s: LevelSprite): void {
    const level = this.level, trig = level.trig, R = this.random
    const zr = getZRange(level, s, s.clipdist)
    const { bottom } = level.extents(s)
    s.z += zr.florz - bottom
    const a = R.Random(2048)
    const dist = R.Random(16) << 4
    const x = s.x + mulscale(dist, trig.Cos(a), 28), y = s.y + mulscale(dist, trig.Sin(a), 28)
    this.spawn(FX.bloodDrop, s.sectnum, x, y, s.z, 0)
    if (s.ang === 1024) this.game.sound(s, 385)
    if (R.Chance(0x5000)) {
      const f = this.spawn(FX.bloodSplat, s.sectnum, x, y, zr.florz - 64, 0)
      if (f) f.ang = a
    }
    this.remove(s)
  }

  /** Blood's fxSpawnBlood: a spurt of blood from a sprite, spraying drops as it flies (fxBloodSpurt) */
  spawnBlood (s: LevelSprite): void {
    const R = this.random
    if (s.sectnum < 0 || findSector(this.level, s.x, s.y, s.z, s.sectnum) < 0) return
    const b = this.spawn(FX.blood, s.sectnum, s.x, s.y, s.z, 0)
    if (!b) return
    b.ang = 1024
    b.xvel = R.Random2(0x6aaaa)
    b.yvel = R.Random2(0x6aaaa)
    b.zvel = -R.Random(0x10aaaa) - 100
    this.game.triggers.post(b.index, SPRITE, 8, CMD.callback, () => this.bloodSpurt(b))
  }

  /** Blood's fxBloodSpurt: every 6 clock ticks while the spurt flies, a drop with its speed over 256 */
  /**
   * Blood's fxZombieBloodSpurt: the headless zombie's neck spurts from its top, every 4 clock ticks while data1
   * lasts (4 off it each time), then again after 60 while data2 lasts (data1 back to 40)
   */
  zombieSpurt (s: LevelSprite): void {
    const level = this.level, R = this.random, x = level.x(s)
    if (!x || s.statnum >= 1024) return
    const { top } = level.extents(s)
    const f = this.spawn(27, s.sectnum, s.x, s.y, top, 0)
    // (v1.11's, BLOOD.EXE 0x740fd: the zombie's own speed, spread in x and y, and up by 0x6aaaa)
    if (f) {
      f.xvel = s.xvel + R.Random2(0x11111)
      f.yvel = s.yvel + R.Random2(0x11111)
      f.zvel = s.zvel - 0x6aaaa
    }
    if (x.data1 > 0) { this.game.triggers.post(s.index, SPRITE, 4, CMD.callback, () => this.zombieSpurt(s)); x.data1 -= 4 }
    else if (x.data2 > 0) { this.game.triggers.post(s.index, SPRITE, 60, CMD.callback, () => this.zombieSpurt(s)); x.data1 = 40; x.data2-- }
  }

  bloodSpurt (s: LevelSprite): void {
    if (s.statnum !== STAT.fx) return
    const b = this.spawn(FX.blood, s.sectnum, s.x, s.y, s.z, 0)
    if (b) {
      b.ang = 0
      b.xvel = s.xvel >> 8
      b.yvel = s.yvel >> 8
      b.zvel = s.zvel >> 8
    }
    this.game.triggers.post(s.index, SPRITE, 6, CMD.callback, () => this.bloodSpurt(s))
  }

  /** Blood's fxDynPuff on a lit thing (TNT): a puff of smoke from its fuse every 12 clock ticks while it falls */
  dynPuff (s: LevelSprite): void {
    if (s.statnum >= 1024) return
    const level = this.level, trig = level.trig
    if (s.zvel) {
      const t = level.res.tiles[s.picnum] || { w: 0 }
      const dist = (s.xrepeat * (t.w >> 1)) >> 2
      const x = s.x + mulscale(dist, trig.Cos((s.ang - 512) & 2047), 30), y = s.y + mulscale(dist, trig.Sin((s.ang - 512) & 2047), 30)
      const f = this.spawn(FX.puff, s.sectnum, x, y, s.z, 0)
      if (f) { f.xvel = s.xvel; f.yvel = s.yvel; f.zvel = s.zvel }
    }
    this.game.triggers.post(s.index, SPRITE, 12, CMD.callback, () => this.dynPuff(s))
  }

  /** Blood's GibSprite: a gibList entry's effects, then its things, from a sprite */
  gibSprite (s: LevelSprite, nGib: number, pos: Vec3 | null = null, vel: Vec3 | null = null): void {
    const g = this.gibs[nGib]
    if (!g || s.sectnum < 0) return
    if (g.sound) this.game.sound(s, g.sound)
    for (const f of g.fx) this.gibFx(s, f, pos, vel)
    for (const t of g.things) this.game.things.gibThing(s, t, pos, vel)
  }

  /** Blood's ChanceToCount: of `count`, those that pass a chance each (a draw each unless certain) */
  chanceToCount (chance: number, count: number): number {
    let n = count
    if (chance < 0x10000) for (let i = 0; i < count; i++) if (!this.random.Chance(chance)) n--
    return n
  }

  /** Blood's GibFX: some of an effect, from random places on a sprite's edge (or a given place), flying at random */
  gibFx (s: LevelSprite, g: GibFx, pos: Vec3 | null, vel: Vec3 | null): void {
    const level = this.level, engine = level.engine, trig = level.trig, R = this.random
    const sect = s.sectnum
    const p = pos ? Object.assign({}, pos) : { x: s.x, y: s.y, z: s.z }
    const cz = engine.getceilzofslope(sect, p.x, p.y), fz = engine.getflorzofslope(sect, p.x, p.y)
    const n = this.chanceToCount(g.chance, g.count)
    const dz1 = fz - p.z, dz2 = p.z - cz
    const { top, bottom } = level.extents(s)
    for (let i = 0; i < n; i++) {
      if (!pos && (s.cstat & 48) === 0) {
        const a = R.Random(2048)
        p.x = s.x + mulscale(s.clipdist << 2, trig.Cos(a), 30)
        p.y = s.y + mulscale(s.clipdist << 2, trig.Sin(a), 30)
        p.z = bottom - R.Random(bottom - top)
      }
      const f = this.spawn(g.fx, sect, p.x, p.y, p.z, 0)
      if (!f) continue
      if (g.pal < 0) f.pal = s.pal
      if (vel) {
        f.xvel = vel.x + R.Random2(g.across)
        f.yvel = vel.y + R.Random2(g.across)
        f.zvel = vel.z - R.Random(g.up)
      } else {
        f.xvel = R.Random2(Math.trunc((g.across << 18) / 120))
        f.yvel = R.Random2(Math.trunc((g.across << 18) / 120))
        const up = Math.trunc((g.up << 18) / 120)
        if ((s.cstat & 48) === 16) f.zvel = R.Random2(up)
        else if (dz2 < dz1 && dz2 < 0x4000) f.zvel = 0
        else if (dz2 > dz1 && dz1 < 0x4000) f.zvel = -R.Random(Math.trunc((Math.abs(g.up) << 18) / 120))
        else if (up < 0) f.zvel = -R.Random(Math.trunc((Math.abs(g.up) << 18) / 120))
        else f.zvel = R.Random2(up)
      }
    }
  }
}
