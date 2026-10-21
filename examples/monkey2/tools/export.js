// Export the game's data from the original SCUMM files into standard formats, under build/game/data:
//
//   game.json                      the initial object tables, room names, limits, and what else there is
//   rooms/NNN.json                 a room: palette, colour cycles, walk boxes, scales, objects and their verbs
//   rooms/NNN.png                  its images in one atlas: grey is the palette index, alpha whether drawn
//   rooms/NNN-masks.png            the same layout, each pixel's z-planes as bits of its grey value
//   costumes/NNN.json, .png        animation tables, and the cels in a sheet (grey is the costume colour)
//   charsets/N.json, .png          glyph metrics and colour map, and the glyphs in a sheet
//   songs/NNN.json                 an iMUSE song's timing: tempo, markers, loops and jumps per track
//
//   node tools/export.js
import fs from 'fs'
import path from 'path'
import { OriginalData } from '../src/data.js'
import { encodePNG } from './png.js'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const base = path.join(__dirname, '..', 'build')
const out = path.join(base, 'game', 'data')

/** Pack rectangles into rows no wider than `width`; returns positions and the height used. */
function pack (sizes, width) {
  var order = sizes.map((s, i) => i).sort((a, b) => sizes[b].height - sizes[a].height)
  var pos = []
  var x = 0
  var y = 0
  var rowHeight = 0
  for (var i of order) {
    var s = sizes[i]
    if (x + s.width > width) {
      x = 0
      y += rowHeight
      rowHeight = 0
    }
    pos[i] = { x, y }
    x += s.width
    rowHeight = Math.max(rowHeight, s.height)
  }
  return { pos, height: y + rowHeight }
}

/** An image's description in the JSON: where it is in the atlas, and how its strips use the masks. */
function imageEntry (img, at) {
  var planes = {}
  img.masks.forEach((m, p) => {
    if (p === 0) return
    planes[p] = m === null ? null : m.map((strip) => strip ? 1 : 0)
  })
  return { x: at.x, y: at.y, width: img.width, height: img.height, transparentStrips: Array.from(img.transparentStrips), planes }
}

function exportRoom (data, n) {
  var room = data.room(n)
  var images = [{ key: 'background', img: room.background }]
  for (var o of room.objects) {
    for (var state in o.images) images.push({ key: o.id + ':' + state, img: o.images[state] })
    if (o.icon) images.push({ key: o.id + ':icon', img: o.icon })
  }
  var width = Math.max(320, ...images.map((e) => e.img.width))
  var packed = pack(images.map((e) => e.img), width)
  var height = Math.max(1, packed.height)
  var color = new Uint8Array(width * height * 2)
  var masks = new Uint8Array(width * height)
  var entries = {}
  images.forEach((e, i) => {
    var img = e.img
    var at = packed.pos[i]
    for (var y = 0; y < img.height; y++) {
      for (var x = 0; x < img.width; x++) {
        var src = y * img.width + x
        var dst = (at.y + y) * width + at.x + x
        color[dst * 2] = img.pixels[src]
        color[dst * 2 + 1] = img.opaque[src] ? 255 : 0
        var bits = 0
        img.masks.forEach((m, p) => {
          if (!m) return
          var strip = m[x >> 3]
          if (strip && (strip[y] & (0x80 >> (x & 7)))) bits |= 1 << (p - 1)
        })
        masks[dst] = bits
      }
    }
    entries[e.key] = imageEntry(img, at)
  })
  var json = {
    number: room.number,
    width: room.width,
    height: room.height,
    palette: room.palette,
    transparent: room.transparent,
    numZBuffer: room.numZBuffer,
    cycles: room.cycles,
    boxes: room.boxes,
    boxMatrix: room.boxMatrix,
    scales: room.scales,
    localScripts: room.localScripts,
    hasEntry: room.hasEntry,
    hasExit: room.hasExit,
    background: entries.background,
    objects: room.objects.map((o) => {
      var images = {}
      for (var state in o.images) images[state] = entries[o.id + ':' + state]
      return {
        id: o.id,
        x: o.x,
        y: o.y,
        width: o.width,
        height: o.height,
        parent: o.parent,
        parentState: o.parentState,
        walkX: o.walkX,
        walkY: o.walkY,
        actorDir: o.actorDir,
        name: o.name ? String.fromCharCode(...o.name) : null,
        verbs: o.verbs,
        hasImage: o.hasImage,
        images,
        icon: o.icon ? entries[o.id + ':icon'] : null
      }
    })
  }
  var file = path.join(out, 'rooms', String(n).padStart(3, '0'))
  fs.writeFileSync(file + '.json', JSON.stringify(json))
  fs.writeFileSync(file + '.png', encodePNG(width, height, 2, color))
  fs.writeFileSync(file + '-masks.png', encodePNG(width, height, 1, masks))
}

// A cel larger than the screen is never a real picture: some limb tables point into other data, and those cels
// decode until the costume runs out, leaving zeros. Such a cel is stored flat, as its column-order pixels in
// rows of the sheet, up to the last non-zero one.
const FLAT = 1024

function exportCostume (data, n) {
  var model = data.costume(n)
  if (!model) return false
  var isFlat = (c) => c.width > FLAT || c.height > FLAT
  var packedCels = model.cels.filter((c) => !isFlat(c))
  var width = Math.max(64, ...packedCels.map((c) => c.width))
  var packed = pack(packedCels, width)
  var height = packed.height
  var at = new Map()
  packedCels.forEach((c, i) => at.set(c, packed.pos[i]))
  var flats = new Map()
  for (var cel of model.cels) {
    if (!isFlat(cel)) continue
    var length = cel.pixels.length
    while (length > 0 && !cel.pixels[length - 1]) length--
    flats.set(cel, { y: height, length })
    height += Math.ceil(length / width)
  }
  var sheet = new Uint8Array(width * Math.max(1, height))
  for (cel of model.cels) {
    var flat = flats.get(cel)
    if (flat) {
      sheet.set(cel.pixels.subarray(0, flat.length), flat.y * width)
      continue
    }
    var pos = at.get(cel)
    // Cels are stored column by column
    for (var x = 0; x < cel.width; x++) {
      for (var y = 0; y < cel.height; y++) sheet[(pos.y + y) * width + pos.x + x] = cel.pixels[x * cel.height + y]
    }
  }
  var json = {
    numAnim: model.numAnim,
    mirror: model.mirror,
    palette: model.palette,
    cmds: model.cmds,
    anims: model.anims,
    limbCels: model.limbCels,
    cels: model.cels.map((c) => {
      var e = { width: c.width, height: c.height, relX: c.relX, relY: c.relY, moveX: c.moveX, moveY: c.moveY }
      var f = flats.get(c)
      return f ? Object.assign({ flat: f.length, y: f.y }, e) : Object.assign({ x: at.get(c).x, y: at.get(c).y }, e)
    })
  }
  var file = path.join(out, 'costumes', String(n).padStart(3, '0'))
  fs.writeFileSync(file + '.json', JSON.stringify(json))
  fs.writeFileSync(file + '.png', encodePNG(width, Math.max(1, height), 1, sheet))
  return true
}

function exportCharset (data, n) {
  var model = data.charset(n)
  if (!model) return false
  var codes = Object.keys(model.glyphs).map(Number)
  var glyphs = codes.map((c) => model.glyphs[c])
  var width = 256
  var packed = pack(glyphs, width)
  var height = Math.max(1, packed.height)
  var sheet = new Uint8Array(width * height)
  glyphs.forEach((g, i) => {
    var at = packed.pos[i]
    for (var y = 0; y < g.height; y++) {
      for (var x = 0; x < g.width; x++) sheet[(at.y + y) * width + at.x + x] = g.pixels[y * g.width + x]
    }
  })
  var json = { height: model.height, colorMap: model.colorMap, glyphs: {} }
  codes.forEach((c, i) => {
    var g = glyphs[i]
    json.glyphs[c] = { x: packed.pos[i].x, y: packed.pos[i].y, width: g.width, height: g.height, offsX: g.offsX, offsY: g.offsY }
  })
  var file = path.join(out, 'charsets', String(n))
  fs.writeFileSync(file + '.json', JSON.stringify(json))
  fs.writeFileSync(file + '.png', encodePNG(width, height, 1, sheet))
  return true
}

function main () {
  var data = new OriginalData(fs.readFileSync(path.join(base, 'classic/monkey2.000')), fs.readFileSync(path.join(base, 'classic/monkey2.001')))
  for (var dir of ['rooms', 'costumes', 'charsets', 'songs']) fs.mkdirSync(path.join(out, dir), { recursive: true })
  var rooms = Object.keys(data.res.roomOffsets).map(Number)
  for (var n of rooms) exportRoom(data, n)
  var costumes = []
  for (n = 1; n < data.res.costumes.count; n++) if (exportCostume(data, n)) costumes.push(n)
  var charsets = []
  for (n = 1; n < data.maxs.charsets; n++) if (exportCharset(data, n)) charsets.push(n)
  var songs = []
  for (n = 1; n < data.res.sounds.count; n++) {
    var song = data.song(n)
    if (!song) continue
    fs.writeFileSync(path.join(out, 'songs', String(n).padStart(3, '0') + '.json'), JSON.stringify(song))
    songs.push(n)
  }
  var game = {
    maxs: data.maxs,
    roomNames: data.roomNames,
    objects: { count: data.objects.count, owner: Array.from(data.objects.owner), state: Array.from(data.objects.state), classes: Array.from(data.objects.classes) },
    rooms,
    costumes,
    charsets,
    songs
  }
  fs.writeFileSync(path.join(out, 'game.json'), JSON.stringify(game))
  console.log(rooms.length + ' rooms, ' + costumes.length + ' costumes, ' + charsets.length + ' charsets, ' + songs.length + ' songs')
}

main()
