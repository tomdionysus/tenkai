import { IndexedSurface } from '../../../index.ts'
import type { CharsetExport, CharsetModel, CostumeExport, CostumeModel, ExportImage, GameData, GameExport, Glyph, Image, ImageEntry, Maxs, ObjectTables, RoomExport, RoomModel, Song } from './types.ts'

/** Reads a file of the export: a JSON value for a .json path, an image for a .png path, or a promise of either. */
export type ExportReader = (path: string) => unknown

/**
 * The game's data from the export (tools/export.ts): JSON, and PNGs whose grey values are palette indices,
 * costume colours or z-plane bits. It gives the engine the same models as OriginalData, built from those files.
 *
 * The files are loaded before the game starts, by `ExportedData.load(read)`, where `read(path)` returns a JSON
 * value for .json paths and { width, height, channels, data } for .png paths. Node reads them with fs and
 * tools/png.ts; the browser fetches them and decodes images through a canvas.
 */
class ExportedData implements GameData {
  declare game: GameExport
  /** The export's files by path, as read */
  declare files: Record<string, unknown>
  declare maxs: Maxs
  declare roomNames: Record<number, string>
  declare objects: ObjectTables
  declare rooms: Record<number, RoomModel | null>
  declare costumes: Record<number, CostumeModel | null>

  constructor (game: GameExport, files: Record<string, unknown>) {
    this.game = game
    this.files = files
    this.maxs = game.maxs
    this.roomNames = game.roomNames
    this.objects = {
      count: game.objects.count,
      owner: Uint8Array.from(game.objects.owner),
      state: Uint8Array.from(game.objects.state),
      classes: Uint32Array.from(game.objects.classes)
    }
    this.rooms = {}
    this.costumes = {}
  }

  /** Load every file the game needs, then return the data. */
  static async load (read: ExportReader): Promise<ExportedData> {
    // game.json is the export's own, written by tools/export.ts
    var game = await read('game.json') as GameExport
    var files: Record<string, unknown> = {}
    var jobs: Array<Promise<void>> = []
    var want = (p: string) => jobs.push(Promise.resolve(read(p)).then((v) => { files[p] = v }))
    for (var n of game.rooms) {
      var r = 'rooms/' + pad(n, 3)
      want(r + '.json')
      want(r + '.png')
      want(r + '-masks.png')
    }
    for (n of game.costumes) {
      want('costumes/' + pad(n, 3) + '.json')
      want('costumes/' + pad(n, 3) + '.png')
    }
    for (n of game.charsets) {
      want('charsets/' + n + '.json')
      want('charsets/' + n + '.png')
    }
    for (n of game.songs) want('songs/' + pad(n, 3) + '.json')
    await Promise.all(jobs)
    return new ExportedData(game, files)
  }

  hasRoom (n: number): boolean { return this.game.rooms.includes(n) }

  room (n: number): RoomModel | null {
    if (this.rooms[n] === undefined) {
      var p = 'rooms/' + pad(n, 3)
      // The export's own files: the room's JSON and its atlases
      var json = this.files[p + '.json'] as RoomExport | undefined
      this.rooms[n] = json ? roomFromExport(json, this.files[p + '.png'] as ExportImage, this.files[p + '-masks.png'] as ExportImage) : null
    }
    return this.rooms[n]
  }

  costume (n: number): CostumeModel | null {
    if (this.costumes[n] === undefined) {
      var p = 'costumes/' + pad(n, 3)
      // The export's own files: the costume's JSON and its sheet
      var json = this.files[p + '.json'] as CostumeExport | undefined
      this.costumes[n] = json ? costumeFromExport(json, this.files[p + '.png'] as ExportImage) : null
    }
    return this.costumes[n]
  }

  charset (n: number): CharsetModel | null {
    // The export's own files: the charset's JSON and its sheet
    var json = this.files['charsets/' + n + '.json'] as CharsetExport | undefined
    if (!json) return null
    var png = this.files['charsets/' + n + '.png'] as ExportImage
    var sheet = new IndexedSurface({ width: png.width, height: png.height, pixels: png.data })
    var glyphs: Record<string, Glyph> = {}
    for (var code in json.glyphs) {
      var g = json.glyphs[code]
      // Each glyph cut out of the sheet onto its own opaque surface, which the charset draws from
      var surface = new IndexedSurface({ width: g.width, height: g.height })
      surface.blit(sheet, { sx: g.x, sy: g.y, w: g.width, h: g.height })
      glyphs[code] = { width: g.width, height: g.height, offsX: g.offsX, offsY: g.offsY, pixels: surface.pixels, surface }
    }
    return { height: json.height, colorMap: json.colorMap, glyphs }
  }

  // The export's own file: the song's timing
  song (n: number): Song | null { return (this.files['songs/' + pad(n, 3) + '.json'] as Song | undefined) || null }

  /** There is no bytecode in the export: every script is generated JavaScript. */
  script (): Uint8Array | null { return null }
}

function pad (n: number, width: number): string { return String(n).padStart(width, '0') }

/** Cut an image out of a room's atlases, back into the decoded form gfx.ts produces. */
function imageFromAtlas (entry: ImageEntry, atlas: ExportImage, maskAtlas: ExportImage): Image {
  var w = entry.width
  var h = entry.height
  var pixels = new Uint8Array(w * h)
  var opaque = new Uint8Array(w * h)
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var i = (entry.y + y) * atlas.width + entry.x + x
      pixels[y * w + x] = atlas.data[i * 2]
      opaque[y * w + x] = atlas.data[i * 2 + 1] ? 1 : 0
    }
  }
  var masks: Image['masks'] = []
  for (var p in entry.planes) {
    var strips = entry.planes[p]
    var plane = Number(p)
    if (strips === null) {
      masks[plane] = null
      continue
    }
    masks[plane] = strips.map((has, s) => {
      if (!has) return null
      var rows = new Uint8Array(h)
      for (var y2 = 0; y2 < h; y2++) {
        var bits = 0
        for (var b = 0; b < 8; b++) {
          var x2 = s * 8 + b
          if (x2 < w && (maskAtlas.data[(entry.y + y2) * maskAtlas.width + entry.x + x2] & (1 << (plane - 1)))) bits |= 0x80 >> b
        }
        rows[y2] = bits
      }
      return rows
    })
  }
  return { width: w, height: h, pixels, opaque, transparentStrips: Uint8Array.from(entry.transparentStrips), masks }
}

function roomFromExport (json: RoomExport, atlas: ExportImage, maskAtlas: ExportImage): RoomModel {
  function cut (entry: ImageEntry): Image
  function cut (entry: ImageEntry | null): Image | null
  function cut (entry: ImageEntry | null): Image | null { return entry ? imageFromAtlas(entry, atlas, maskAtlas) : null }
  return {
    number: json.number,
    width: json.width,
    height: json.height,
    palette: json.palette,
    transparent: json.transparent,
    numZBuffer: json.numZBuffer,
    cycles: json.cycles,
    boxes: json.boxes,
    boxMatrix: json.boxMatrix,
    scales: json.scales,
    localScripts: json.localScripts,
    hasEntry: json.hasEntry,
    hasExit: json.hasExit,
    background: cut(json.background),
    objects: json.objects.map((o) => {
      var images: Record<string, Image> = {}
      for (var state in o.images) images[state] = cut(o.images[state])
      return Object.assign({}, o, {
        room: json.number,
        name: o.name === null ? null : Array.from(o.name, (ch) => ch.charCodeAt(0)),
        verbs: numberKeys(o.verbs),
        images,
        icon: cut(o.icon)
      })
    })
  }
}

function costumeFromExport (json: CostumeExport, sheet: ExportImage): CostumeModel {
  return {
    numAnim: json.numAnim,
    mirror: json.mirror,
    palette: json.palette,
    cmds: json.cmds,
    anims: json.anims,
    limbCels: json.limbCels.map((m) => m ? numberKeys(m) : m),
    cels: json.cels.map((c) => {
      // Cels are column by column, as the costume renderer reads them
      if (c.flat !== undefined) {
        // An oversized cel, stored as its first pixels in order. The rest are zero, and the renderer reads
        // pixels past the end of the array as zero too, so they are not allocated.
        var prefix = sheet.data.slice(c.y * sheet.width, c.y * sheet.width + c.flat)
        return { width: c.width, height: c.height, relX: c.relX, relY: c.relY, moveX: c.moveX, moveY: c.moveY, pixels: prefix }
      }
      var pixels = new Uint8Array(c.width * c.height)
      for (var x = 0; x < c.width; x++) {
        for (var y = 0; y < c.height; y++) pixels[x * c.height + y] = sheet.data[(c.y + y) * sheet.width + c.x + x]
      }
      return { width: c.width, height: c.height, relX: c.relX, relY: c.relY, moveX: c.moveX, moveY: c.moveY, pixels }
    })
  }
}

function numberKeys<T> (obj: Record<string, T>): Record<number, T> {
  var out: Record<number, T> = {}
  for (var k in obj) out[Number(k)] = obj[k]
  return out
}

export { ExportedData }
