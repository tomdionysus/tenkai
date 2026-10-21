// A level of the game on the server: the map's sectors, walls and sprites as live, changing state, their Blood
// extras, the engine's queries over them, and Blood's per-sprite velocities. No Tenkai here: the server is the game.
import fs from 'fs'
import path from 'path'
import RFF from '../../formats/rff.ts'
import BloodMap from '../../formats/map.ts'
import Art from '../../formats/art.ts'
import { Engine, Trig } from '../../common/engine.ts'
import { SeqLibrary } from './seq.ts'
import BloodExe from '../../formats/exe.ts'
import qavRead from '../../formats/qav.ts'
import type { Qav } from '../../formats/qav.ts'
import type { MapStart, Sprite, XSector, XSprite, XWall } from '../../formats/map.ts'
import type { AiStateInfo, AmmoItem, DudeInfo, ExplodeInfo, FxData, GibList, GibThing, ItemInfo, MissileInfo, ThingInfo, VectorData, WeaponItem } from '../../formats/exe.ts'
import type { TileInfo } from '../../common/types.ts'
import type { LevelSector, LevelSprite, LevelWall } from './types.ts'

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname)

/** BLOOD.INI: its sections by name (lower case), each its keys (lower case) and values */
export type Ini = Record<string, Record<string, string>>

/** The original's tables, read out of its executable */
export interface Tables {
  dudeInfo: Record<number, DudeInfo>
  vectorData: VectorData[]
  weaponItems: Record<number, WeaponItem>
  ammoItems: Record<number, AmmoItem>
  items: Record<number, ItemInfo>
  missileInfo: MissileInfo[]
  thingInfo: Record<number, ThingInfo>
  explodeInfo: ExplodeInfo[]
  gibThings: GibThing[]
  fxData: FxData[]
  gibList: GibList[]
  aiStates: Map<number, AiStateInfo>
  weaponUpgrade: number[][]
}

/** What every level shares: the archives, the tiles' sizes, the tables. Loaded once. */
export class Resources {
  declare blood: RFF
  declare tiles: Record<number, TileInfo>
  declare surface: Buffer
  declare trig: Trig
  declare ini: Ini
  declare seqs: SeqLibrary
  declare surfType: Uint8Array
  declare tables: Tables
  declare qavs: Record<number, Qav>

  constructor (dir = path.join(ROOT, 'original')) {
    this.blood = RFF.load(path.join(dir, 'BLOOD.RFF'))
    const art = new Art(fs.readFileSync(path.join(dir, 'SHARE000.ART')))
    this.tiles = {}
    // (with its pixels, column by column: Blood's VectorScan lets a shot through a see-through pixel)
    for (const t of art.tiles) this.tiles[t.number] = { w: t.width, h: t.height, xo: t.xoffset, yo: t.yoffset, view: t.view, frames: t.frames, anim: t.animType, speed: t.speed, pixels: t.pixels }
    this.surface = fs.readFileSync(path.join(dir, 'SURFACE.DAT'))
    this.trig = new Trig(this.blood.read('COSINE.DAT'), fs.readFileSync(path.join(dir, 'TABLES.DAT')))
    this.ini = parseIni(fs.readFileSync(path.join(dir, 'BLOOD.INI'), 'latin1'))
    this.seqs = new SeqLibrary(this.blood)
    // The original's own tables, read out of its executable
    const exe = BloodExe.load(path.join(dir, 'BLOOD.EXE'))
    // Each tile's surface (SURFACE.DAT, a byte a tile): what a shot leaves on it (VECTORDATA's surfaces)
    this.surfType = new Uint8Array(fs.readFileSync(path.join(ROOT, 'original', 'SURFACE.DAT')))
    this.tables = { dudeInfo: exe.dudeInfo(), vectorData: exe.vectorData(), weaponItems: exe.weaponItems(), ammoItems: exe.ammoItems(), items: exe.items(), missileInfo: exe.missileInfo(), thingInfo: exe.thingInfo(), explodeInfo: exe.explodeInfo(), gibThings: exe.gibThings(), fxData: exe.fxData(), gibList: exe.gibList(), aiStates: exe.aiStates(), weaponUpgrade: exe.weaponUpgrade() }
    this.qavs = {}
    for (const e of this.blood.ofType('QAV')) this.qavs[e.id] = qavRead(this.blood.read(e))
  }

  map (name: string): BloodMap { return new BloodMap(this.blood.read(name.toUpperCase() + '.MAP')) }
}

export function parseIni (text: string): Ini {
  const out: Ini = {}
  let section: Record<string, string> | null = null
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/;.*$/, '').trim()
    if (!line) continue
    const m = /^\[(.+)\]$/.exec(line)
    if (m) { section = out[m[1].toLowerCase()] = {}; continue }
    const kv = /^([^=]+?)\s*=\s*(.*)$/.exec(line)
    if (kv && section) section[kv[1].trim().toLowerCase()] = kv[2].trim()
  }
  return out
}

export default class Level {
  declare res: Resources
  declare name: string
  /** Its section of BLOOD.INI (its title, song, endings) */
  declare info: Record<string, string>
  declare start: MapStart
  declare visibility: number
  declare skyOffsets: number[]
  declare pskybits: number
  declare sectors: LevelSector[]
  declare walls: LevelWall[]
  declare xsectors: XSector[]
  declare xwalls: XWall[]
  declare xsprites: XSprite[]
  declare sprites: LevelSprite[]
  /** Changes when sprites move between sectors, are added or removed (the engine's lists are made again) */
  declare stamp: number
  declare engine: Engine
  declare trig: Trig
  declare velFloor: Int32Array
  declare velCeil: Int32Array
  /** The next never-used sprite index (set at the first spawn or removal) */
  declare nextFree?: number
  /** The freed sprite indexes, first freed first (set with nextFree) */
  declare freed: number[]
  /** Each sector's upper and lower link marker (a sprite index, or -1), from physics' linkSectors */
  declare upperLink?: Int32Array
  declare lowerLink?: Int32Array

  /**
   * @param name The map, as BLOOD.INI names it (e1m1)
   */
  constructor (res: Resources, name: string) {
    this.res = res
    this.name = name.toLowerCase()
    const map = res.map(name)
    this.info = res.ini[this.name] || {}
    this.start = map.start
    this.visibility = map.visibility
    this.skyOffsets = map.skyOffsets
    this.pskybits = map.pskybits
    // Blood's type is the lotag, for sectors and walls as for sprites
    this.sectors = map.sectors.map((s) => Object.assign(s, { type: s.lotag }))
    this.walls = map.walls.map((w) => Object.assign(w, { type: w.lotag }))
    this.xsectors = map.xsectors
    this.xwalls = map.xwalls
    this.xsprites = map.xsprites
    // Sprites keep their Build fields; Blood's own: type (the lotag), flags (the hitag), velocities beside them
    this.sprites = map.sprites.map((s, i) => Object.assign(s, { index: i, type: s.lotag, flags: s.hitag }))
    for (const s of this.sprites) s.xvel = s.yvel = s.zvel = 0
    this.stamp = 0
    this.engine = new Engine(this, res.trig, res.tiles)
    this.trig = res.trig
    /** Sector floor and ceiling velocities (lifts carry what stands on them) */
    this.velFloor = new Int32Array(this.sectors.length)
    this.velCeil = new Int32Array(this.sectors.length)
  }

  /** A sprite's extra (XSPRITE), or null */
  x (sprite: Sprite): XSprite | null { return sprite.extra >= 0 ? this.xsprites[sprite.extra] : null }
  xs (sectnum: number): XSector | null { const s = this.sectors[sectnum]; return s && s.extra >= 0 ? this.xsectors[s.extra] : null }
  xw (wallnum: number): XWall | null { const w = this.walls[wallnum]; return w && w.extra >= 0 ? this.xwalls[w.extra] : null }

  /** A sprite moved between sectors, was added or removed: the engine's lists are made again */
  touched (): void { this.stamp++; this.engine.touched() }

  /** Blood's GetSpriteExtents: the top and bottom z of a sprite, by its tile, offset and yrepeat */
  extents (s: Sprite): { top: number, bottom: number } {
    let top = s.z, bottom = s.z
    if ((s.cstat & 0x30) !== 0x20) {
      const t = this.res.tiles[s.picnum] || { h: 0, yo: 0 }
      const height = t.h
      const center = (height >> 1) + t.yo
      top -= (s.yrepeat << 2) * center
      bottom += (s.yrepeat << 2) * (height - center)
    }
    return { top, bottom }
  }

  /** A new sprite in a sector, of a status, returned (Blood's actSpawnSprite, without the extra) */
  spawn (sectnum: number, x: number, y: number, z: number, statnum: number, fields: Partial<LevelSprite> = {}): LevelSprite {
    const s: LevelSprite = Object.assign({ x, y, z, cstat: 0, picnum: 0, shade: 0, pal: 0, clipdist: 0, filler: 0, xrepeat: 64, yrepeat: 64, xoffset: 0, yoffset: 0, sectnum, statnum, ang: 0, owner: -1, xvel: 0, yvel: 0, zvel: 0, lotag: 0, hitag: 0, extra: -1, type: 0, flags: 0 }, fields, { index: 0 })
    // Blood's free list is first in, first out: the never-used sprites in order (after the map's), then the freed
    // ones in the order they were freed; so a new sprite takes the next index (as the original's 799, 800, ... in
    // BLOOD000), and an index freed is not taken again soon (its stale events, Blood's, keep to it)
    if (this.nextFree === undefined) { this.nextFree = this.sprites.length; this.freed = [] }
    let i: number | undefined
    if (this.nextFree < 4096) i = this.nextFree++
    else i = this.freed.shift()
    if (i === undefined) i = this.sprites.length
    this.sprites[i] = s
    s.index = i
    this.touched()
    return s
  }

  /** Frees a sprite (Blood's actPostSprite to kStatFree): to the free list's end */
  remove (s: LevelSprite): void {
    if (s.statnum !== 1024) {
      if (this.nextFree === undefined) { this.nextFree = this.sprites.length; this.freed = [] }
      if (this.sprites[s.index] === s) this.freed.push(s.index)
    }
    s.statnum = 1024; s.sectnum = -1; this.touched()
  }
}
