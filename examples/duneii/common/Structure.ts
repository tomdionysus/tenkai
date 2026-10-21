// One structure, with the original's fields for building (notes/records.md "Structure"): what it is, whose (and
// who built it), its top-left tile and the tiles it covers, its hit points, its state (-2 to be worked out, -1
// just built, 0 idle, 1 busy, 2 ready), what it builds (objectType) and the thing in production (linked: the type of
// structure or unit, or null), the countdown of that production (its build time << 8, less 256 a step at full
// health) with the 256ths of a credit carried over, and its hold, repair and upgrade flags. A structure held by a
// yard before it is put down is not on the map. Its script engine runs BUILD.EMC.

import { ScriptEngine } from './ScriptEngine.ts'
import type { BuildOptions, InProduction, StructureAnimation, StructureSnapshot, Target } from './types.ts'

/** The options of a {@link Structure}. */
export interface StructureOptions {
  id: number
  type: number
  house: number
  tile: number
  hp: number
  size?: number[]
  layout?: number
}

export class Structure {
  declare id: number
  declare type: number
  declare house: number
  declare creatorHouse: number
  declare tile: number
  declare hp: number
  declare hitpointsMax: number
  declare size: number[]
  declare layout: number
  declare notOnMap: boolean
  declare state: number
  /** What it builds next: a structure type for a yard, a unit type for a factory (-1 none) */
  declare objectType: number
  /** What is in production: { kind: 'structure' | 'unit', type, id } (id of a structure held for a yard), or null */
  declare linked: InProduction | null
  declare countDown: number
  declare buildCostRemainder: number
  declare onHold: boolean
  /** The unit it has called to it (a refinery's harvester heading back), or 0 */
  declare incoming: number
  /** The unit inside it (a harvester in a refinery), or 0 */
  declare docked: number
  declare repairing: boolean
  declare upgrading: boolean
  declare degrades: boolean
  declare upgradeLevel: number
  declare upgradeTimeLeft: number
  /** A turret's facing (0-255, in eighths: its script turns it) */
  declare facing: number
  /** Its BUILD.EMC engine (its delay: script ticks it waits) */
  declare script: ScriptEngine
  /** Its animation running, or null, and the tile set of its icon group it shows */
  declare animation?: StructureAnimation | null
  declare frame?: number
  /** A palace's: the game tick until which it waits for the Death Hand's target (0 none) */
  declare missileUntil?: number
  /** A factory's offer, for its player's page */
  declare options?: BuildOptions
  /** A yard's finished structure: the tiles it may be put down on, or null */
  declare places?: number[] | null
  /** A wall's piece (by its neighbours) */
  declare piece?: number
  /** Being destroyed (its script's explosions running) */
  declare dying?: boolean
  /** A starport's units delivered and waiting to come out */
  declare cargo?: number[]
  /** What it fires at, cleared when another house takes it */
  declare target?: Target | null

  constructor ({ id, type, house, tile, hp, size = [1, 1], layout = 0 }: StructureOptions) {
    this.id = id
    this.type = type
    this.house = house
    this.creatorHouse = house
    this.tile = tile
    this.hp = hp
    this.hitpointsMax = hp
    this.size = size
    this.layout = layout
    this.notOnMap = false
    this.state = Structure.JUST_BUILT
    /** What it builds next: a structure type for a yard, a unit type for a factory (-1 none) */
    this.objectType = -1
    /** What is in production: { kind: 'structure' | 'unit', type, id } (id of a structure held for a yard), or null */
    this.linked = null
    this.countDown = 0
    this.buildCostRemainder = 0
    this.onHold = false
    /** The unit it has called to it (a refinery's harvester heading back), or 0 */
    this.incoming = 0
    /** The unit inside it (a harvester in a refinery), or 0 */
    this.docked = 0
    this.repairing = false
    this.upgrading = false
    this.degrades = false
    this.upgradeLevel = 0
    this.upgradeTimeLeft = 0
    /** A turret's facing (0-255, in eighths: its script turns it) */
    this.facing = 128
    /** Its BUILD.EMC engine (its delay: script ticks it waits) */
    this.script = new ScriptEngine()
  }

  static get DETECT () { return -2 }
  static get JUST_BUILT () { return -1 }
  static get IDLE () { return 0 }
  static get BUSY () { return 1 }
  static get READY () { return 2 }

  /** The tiles it covers. */
  get tiles (): number[] {
    const out: number[] = []
    const x = this.tile & 63
    const y = this.tile >> 6
    for (let dy = 0; dy < this.size[1]; dy++) {
      for (let dx = 0; dx < this.size[0]; dx++) out.push(((y + dy) << 6) | (x + dx))
    }
    return out
  }

  snapshot (): StructureSnapshot {
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(this)) {
      const v: unknown = this[k as keyof this]
      if (k === 'script') out.script = this.script.snapshot()
      else if (Array.isArray(v)) out[k] = v.slice()
      else if (v && typeof v === 'object') out[k] = Object.assign({}, v)
      else out[k] = v
    }
    out.tiles = this.tiles
    // Every field it has, as copied
    return out as StructureSnapshot
  }

  static from (s: StructureSnapshot): Structure {
    const { tiles, script, ...rest } = s
    const st = new Structure(rest)
    Object.assign(st, rest)
    st.size = rest.size.slice()
    st.linked = rest.linked ? Object.assign({}, rest.linked) : null
    if (script) st.script = ScriptEngine.from(script)
    return st
  }
}
