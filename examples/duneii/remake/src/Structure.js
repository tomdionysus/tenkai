// One structure, with the original's fields for building (notes/records.md "Structure"): what it is, whose (and
// who built it), its top-left tile and the tiles it covers, its hit points, its state (-2 to be worked out, -1
// just built, 0 idle, 1 busy, 2 ready), what it builds (objectType) and the thing in production (linked: the type of
// structure or unit, or null), the countdown of that production (its build time << 8, less 256 a step at full
// health) with the 256ths of a credit carried over, and its hold, repair and upgrade flags. A structure held by a
// yard before it is put down is not on the map. Its script engine runs BUILD.EMC.

import { ScriptEngine } from './ScriptEngine.js'

export class Structure {
  constructor ({ id, type, house, tile, hp, size = [1, 1], layout = 0 }) {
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
  get tiles () {
    const out = []
    const x = this.tile & 63
    const y = this.tile >> 6
    for (let dy = 0; dy < this.size[1]; dy++) {
      for (let dx = 0; dx < this.size[0]; dx++) out.push(((y + dy) << 6) | (x + dx))
    }
    return out
  }

  snapshot () {
    const out = {}
    for (const k of Object.keys(this)) {
      const v = this[k]
      if (k === 'script') out.script = v.snapshot()
      else if (Array.isArray(v)) out[k] = v.slice()
      else if (v && typeof v === 'object') out[k] = Object.assign({}, v)
      else out[k] = v
    }
    out.tiles = this.tiles
    return out
  }

  static from (s) {
    const { tiles, script, ...rest } = s
    const st = new Structure(rest)
    Object.assign(st, rest)
    st.size = rest.size.slice()
    st.linked = rest.linked ? Object.assign({}, rest.linked) : null
    if (script) st.script = ScriptEngine.from(script)
    return st
  }
}
