import { IndexedSurface } from '../../../index.js'
/**
 * The game's data from the export (tools/export.js): JSON, and PNGs whose grey values are palette indices,
 * costume colours or z-plane bits. It gives the engine the same models as OriginalData, built from those files.
 *
 * The files are loaded before the game starts, by `ExportedData.load(read)`, where `read(path)` returns a JSON
 * value for .json paths and { width, height, channels, data } for .png paths. Node reads them with fs and
 * tools/png.js; the browser fetches them and decodes images through a canvas.
 */
class ExportedData {
  constructor (game, files) {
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
  static async load (read) {
    var game = await read('game.json')
    var files = {}
    var jobs = []
    var want = (p) => jobs.push(Promise.resolve(read(p)).then((v) => { files[p] = v }))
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

  hasRoom (n) { return this.game.rooms.includes(n) }

  room (n) {
    if (this.rooms[n] === undefined) {
      var p = 'rooms/' + pad(n, 3)
      var json = this.files[p + '.json']
      this.rooms[n] = json ? roomFromExport(json, this.files[p + '.png'], this.files[p + '-masks.png']) : null
    }
    return this.rooms[n]
  }

  costume (n) {
    if (this.costumes[n] === undefined) {
      var p = 'costumes/' + pad(n, 3)
      var json = this.files[p + '.json']
      this.costumes[n] = json ? costumeFromExport(json, this.files[p + '.png']) : null
    }
    return this.costumes[n]
  }

  charset (n) {
    var json = this.files['charsets/' + n + '.json']
    if (!json) return null
    var png = this.files['charsets/' + n + '.png']
    var sheet = new IndexedSurface({ width: png.width, height: png.height, pixels: png.data })
    var glyphs = {}
    for (var code in json.glyphs) {
      var g = json.glyphs[code]
      // Each glyph cut out of the sheet onto its own opaque surface, which the charset draws from
      var surface = new IndexedSurface({ width: g.width, height: g.height })
      surface.blit(sheet, { sx: g.x, sy: g.y, w: g.width, h: g.height })
      glyphs[code] = { width: g.width, height: g.height, offsX: g.offsX, offsY: g.offsY, pixels: surface.pixels, surface }
    }
    return { height: json.height, colorMap: json.colorMap, glyphs }
  }

  song (n) { return this.files['songs/' + pad(n, 3) + '.json'] || null }

  /** There is no bytecode in the export: every script is generated JavaScript. */
  script () { return null }
}

function pad (n, width) { return String(n).padStart(width, '0') }

/** Cut an image out of a room's atlases, back into the decoded form gfx.js produces. */
function imageFromAtlas (entry, atlas, maskAtlas) {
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
  var masks = []
  for (var p in entry.planes) {
    var strips = entry.planes[p]
    if (strips === null) {
      masks[p] = null
      continue
    }
    masks[p] = strips.map((has, s) => {
      if (!has) return null
      var rows = new Uint8Array(h)
      for (var y2 = 0; y2 < h; y2++) {
        var bits = 0
        for (var b = 0; b < 8; b++) {
          var x2 = s * 8 + b
          if (x2 < w && (maskAtlas.data[(entry.y + y2) * maskAtlas.width + entry.x + x2] & (1 << (p - 1)))) bits |= 0x80 >> b
        }
        rows[y2] = bits
      }
      return rows
    })
  }
  return { width: w, height: h, pixels, opaque, transparentStrips: Uint8Array.from(entry.transparentStrips), masks }
}

function roomFromExport (json, atlas, maskAtlas) {
  var cut = (entry) => entry ? imageFromAtlas(entry, atlas, maskAtlas) : null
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
      var images = {}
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

function costumeFromExport (json, sheet) {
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

function numberKeys (obj) {
  var out = {}
  for (var k in obj) out[Number(k)] = obj[k]
  return out
}

export { ExportedData }
