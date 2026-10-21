/**
 * Where the engine gets the game's data: rooms, costumes, charsets, songs, and the initial object tables. All
 * of it comes as plain models (see each module), so the engine does not care whether they were read from the
 * original SCUMM files or from exported PNG and JSON.
 *
 * OriginalData reads the SCUMM files; ExportedData (data-exported.ts) reads the export.
 */
import { Resources, findBlock, verbEntry, u16 } from './resources.ts'
import { decodeImage } from './gfx.ts'
import { boxesModel } from './boxes.ts'
import { costumeModel } from './costume.ts'
import { charsetModel } from './charset.ts'
import { parseSong } from './midi.ts'
import type { Room, RoomObject } from './resources.ts'
import type { CharsetModel, CostumeModel, Cycle, GameData, Image, Maxs, ObjectModel, ObjectTables, RoomModel, Song } from './types.ts'

class OriginalData implements GameData {
  declare res: Resources
  declare maxs: Maxs
  declare roomNames: Record<number, string>
  declare objects: ObjectTables
  declare rooms: Record<number, RoomModel | null>

  constructor (index: ArrayBuffer | Uint8Array, data: ArrayBuffer | Uint8Array) {
    this.res = new Resources(index, data)
    this.maxs = this.res.maxs
    this.roomNames = this.res.roomNames
    var o = this.res.objects
    this.objects = { count: o.count, owner: o.owner, state: o.state, classes: o.classes }
    this.rooms = {}
  }

  hasRoom (n: number): boolean { return this.res.roomOffsets[n] != null }

  room (n: number): RoomModel | null {
    if (!this.rooms[n]) {
      var r = this.res.room(n)
      this.rooms[n] = r ? roomModel(r, this.res) : null
    }
    return this.rooms[n]
  }

  costume (n: number): CostumeModel | null {
    var block = this.res.costume(n)
    return block ? costumeModel(block) : null
  }

  charset (n: number): CharsetModel | null {
    var block = this.res.charset(n)
    return block ? charsetModel(block) : null
  }

  song (n: number): Song | null {
    var block = this.res.sound(n)
    return block ? parseSong(block) : null
  }

  /** A global script's bytecode, for the interpreter. */
  script (n: number): Uint8Array | null { return this.res.script(n) }
}

/**
 * A room as data:
 *   number, width, height, palette (768 values), transparent, numZBuffer
 *   cycles: [{ slot, delay, flags, start, end }]  colour cycling
 *   boxes: [box], boxMatrix: [n], scales: [{ s1, y1, s2, y2 }]
 *   background: a decoded image (see gfx.ts), with its z-plane masks
 *   objects: [object]
 *   localScripts: [script number], hasEntry, hasExit
 * and, for the interpreter only, the room's bytes and the bytecode offsets of its scripts.
 */
function roomModel (r: Room, res: Resources): RoomModel {
  var boxes = boxesModel(r.boxes, r.boxMatrix)
  var model: RoomModel = {
    number: r.number,
    width: r.width!,
    height: r.height!,
    palette: r.palette ? Array.from(r.palette) : null,
    transparent: r.transparent,
    numZBuffer: r.numZBuffer || 1,
    cycles: parseCycles(r.cycles),
    boxes: boxes.list,
    boxMatrix: boxes.matrix,
    scales: r.scales,
    background: decodeImage(r.data, r.image!, r.width!, r.height!, r.transparent, r.numZBuffer || 1),
    objects: r.objects.map((def) => objectModel(def, r, res)),
    localScripts: Object.keys(r.localScripts).map(Number),
    hasEntry: !!r.entryScript,
    hasExit: !!r.exitScript,
    // For the bytecode interpreter
    bytes: r.bytes,
    localScriptOffsets: r.localScripts,
    entryScript: r.entryScript,
    exitScript: r.exitScript
  }
  return model
}

/**
 * An object as data: where it is, how it relates to its parent, where actors walk to use it, its name, which
 * verbs it answers (verb number to the script's key offset), and its images by state, decoded. `icon` is its
 * first image at its own declared size, for verbs and the inventory.
 */
function objectModel (def: RoomObject, r: Room, res: Resources): ObjectModel {
  var d = r.data
  var verbs: Record<number, number> = {}
  var verb = findBlock(def.code, 8, def.code.length, 'VERB')
  if (verb) {
    for (var at = verb.data; def.code[at]; at += 3) verbs[def.code[at]] = verbEntry(def.code, def.code[at])
  }
  var images: Record<string, Image> = {}
  for (var state in def.images) {
    if (def.width && def.height) images[state] = decodeImage(d, def.images[Number(state)], def.width, def.height & ~7, r.transparent, r.numZBuffer || 1)
  }
  var icon: Image | null = null
  if (def.imageBlock && def.images[1]) {
    var imhd = findBlock(d, def.imageBlock.data, def.imageBlock.end, 'IMHD')!
    var w = u16(d, imhd.data + 12)
    var h = u16(d, imhd.data + 14)
    if (w && h) icon = decodeImage(d, def.images[1], w, h & ~7, r.transparent, 0)
  }
  return {
    id: def.id,
    room: r.number,
    x: def.x,
    y: def.y,
    width: def.width,
    height: def.height,
    parent: def.parent,
    parentState: def.parentState,
    walkX: def.walkX,
    walkY: def.walkY,
    actorDir: def.actorDir,
    name: def.name ? Array.from(def.name) : null,
    verbs,
    images,
    hasImage: !!def.imageBlock,
    icon,
    // For the bytecode interpreter
    code: def.code,
    codeOffset: def.codeOffset
  }
}

function parseCycles (cycl: Uint8Array | null): Cycle[] {
  var out: Cycle[] = []
  if (!cycl) return out
  var at = 0
  var j: number
  while ((j = cycl[at++]) !== 0 && j !== undefined) {
    at += 2
    var delay = Math.floor(16384 / ((cycl[at] << 8) | cycl[at + 1]))
    at += 2
    var flags = (cycl[at] << 8) | cycl[at + 1]
    at += 2
    out.push({ slot: j, delay, flags, start: cycl[at], end: cycl[at + 1] })
    at += 2
  }
  return out
}

export { OriginalData, roomModel }
