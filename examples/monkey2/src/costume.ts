/**
 * SCUMM costumes: an actor's animations, made of up to sixteen limbs drawn one over another. Each animation is
 * stored for four directions, and sets, for each limb, a run of commands in a shared command table; each
 * command picks a cel (a picture) for the limb. In a v5 COST block cels are run-length encoded down their
 * columns; costumeModel turns a block into plain data, which is all the rest of this file uses.
 */
import { u16, s16 } from './resources.ts'
import type { Pixels } from '../../../lib/IndexedSurface.ts'
import type { AnimEntry, Cel, CostumeModel } from './types.ts'

/** Where a costume is drawn: an indexed screen buffer, its z-plane test, and the shadow colour of a colour. */
export interface CostumeTarget {
  pixels: Pixels
  width: number
  height: number
  /** Whether the z-plane hides the actor at a screen pixel */
  masked (x: number, y: number): boolean
  shadow (color: number): number
}

/** How an actor's costume is drawn: where, facing which way, at what scale, through which colours. */
export interface CostumeDrawOptions {
  x: number
  y: number
  facing: number
  scaleX: number
  scaleY: number
  /** The actor's colours for costume colours, 255 (or missing) for the costume's own */
  palette: number[]
  shadowMode: number
}

/** The rectangle a costume covered, in screen coordinates (left above right when nothing was drawn). */
export interface DrawnRect {
  left: number
  top: number
  right: number
  bottom: number
}

// The order in which a scaled costume drops rows and columns: a pixel at scale table index i is drawn when
// SCALE_TABLE[i] < scale
const SCALE_TABLE = [
  0xFF, 0xFD, 0x7D, 0xBD, 0x3D, 0xDD, 0x5D, 0x9D, 0x1D, 0xED, 0x6D, 0xAD, 0x2D, 0xCD, 0x4D, 0x8D,
  0x0D, 0xF5, 0x75, 0xB5, 0x35, 0xD5, 0x55, 0x95, 0x15, 0xE5, 0x65, 0xA5, 0x25, 0xC5, 0x45, 0x85,
  0x05, 0xF9, 0x79, 0xB9, 0x39, 0xD9, 0x59, 0x99, 0x19, 0xE9, 0x69, 0xA9, 0x29, 0xC9, 0x49, 0x89,
  0x09, 0xF1, 0x71, 0xB1, 0x31, 0xD1, 0x51, 0x91, 0x11, 0xE1, 0x61, 0xA1, 0x21, 0xC1, 0x41, 0x81,
  0x01, 0xFB, 0x7B, 0xBB, 0x3B, 0xDB, 0x5B, 0x9B, 0x1B, 0xEB, 0x6B, 0xAB, 0x2B, 0xCB, 0x4B, 0x8B,
  0x0B, 0xF3, 0x73, 0xB3, 0x33, 0xD3, 0x53, 0x93, 0x13, 0xE3, 0x63, 0xA3, 0x23, 0xC3, 0x43, 0x83,
  0x03, 0xF7, 0x77, 0xB7, 0x37, 0xD7, 0x57, 0x97, 0x17, 0xE7, 0x67, 0xA7, 0x27, 0xC7, 0x47, 0x87,
  0x07, 0xEF, 0x6F, 0xAF, 0x2F, 0xCF, 0x4F, 0x8F, 0x0F, 0xDF, 0x5F, 0x9F, 0x1F, 0xBF, 0x3F, 0x7F,
  0x00, 0x80, 0x40, 0xC0, 0x20, 0xA0, 0x60, 0xE0, 0x10, 0x90, 0x50, 0xD0, 0x30, 0xB0, 0x70, 0xF0,
  0x08, 0x88, 0x48, 0xC8, 0x28, 0xA8, 0x68, 0xE8, 0x18, 0x98, 0x58, 0xD8, 0x38, 0xB8, 0x78, 0xF8,
  0x04, 0x84, 0x44, 0xC4, 0x24, 0xA4, 0x64, 0xE4, 0x14, 0x94, 0x54, 0xD4, 0x34, 0xB4, 0x74, 0xF4,
  0x0C, 0x8C, 0x4C, 0xCC, 0x2C, 0xAC, 0x6C, 0xEC, 0x1C, 0x9C, 0x5C, 0xDC, 0x3C, 0xBC, 0x7C, 0xFC,
  0x02, 0x82, 0x42, 0xC2, 0x22, 0xA2, 0x62, 0xE2, 0x12, 0x92, 0x52, 0xD2, 0x32, 0xB2, 0x72, 0xF2,
  0x0A, 0x8A, 0x4A, 0xCA, 0x2A, 0xAA, 0x6A, 0xEA, 0x1A, 0x9A, 0x5A, 0xDA, 0x3A, 0xBA, 0x7A, 0xFA,
  0x06, 0x86, 0x46, 0xC6, 0x26, 0xA6, 0x66, 0xE6, 0x16, 0x96, 0x56, 0xD6, 0x36, 0xB6, 0x76, 0xF6,
  0x0E, 0x8E, 0x4E, 0xCE, 0x2E, 0xAE, 0x6E, 0xEE, 0x1E, 0x9E, 0x5E, 0xDE, 0x3E, 0xBE, 0x7E, 0xFE
]

/** Directions: SCUMM's old four (0 west, 1 east, 2 south, 3 north) and degrees (0 north, 90 east). */
function newDirToOldDir (dir: number): number {
  if (dir >= 71 && dir <= 109) return 1
  if (dir >= 109 && dir <= 251) return 2
  if (dir >= 251 && dir <= 289) return 0
  return 3
}

function oldDirToNewDir (dir: number): number {
  return [270, 90, 180, 0][dir]
}

/** The animation state of an actor's costume: for each limb, where it is in the command table. */
class CostumeState {
  declare animCounter: number
  declare soundCounter: number
  declare stopped: number
  declare curpos: number[]
  declare start: number[]
  declare end: number[]
  declare frame: number[]

  constructor () { this.reset() }

  reset (): void {
    this.animCounter = 0
    this.soundCounter = 0
    this.stopped = 0
    this.curpos = new Array(16).fill(0xFFFF)
    this.start = new Array(16).fill(0)
    this.end = new Array(16).fill(0)
    this.frame = new Array(16).fill(0xFFFF)
  }
}

/**
 * A costume as data, independent of the file format:
 *   numAnim, mirror, palette: [colour], cmds: [command]
 *   anims[anim]: null, or the limbs it sets: [{ limb, k: 'hide'|'start'|'stop'|'pos', start, end, once }]
 *   limbCels[limb]: { command code: cel index }
 *   cels: [{ width, height, relX, relY, moveX, moveY, pixels }]  pixels column by column, costume colour numbers
 * An animation index is a direction (0 west, 1 east, 2 south, 3 north) plus four times the "frame" scripts ask for.
 */
interface Costume extends CostumeModel {}

class Costume {
  declare id: number

  constructor (model: CostumeModel, id: number) {
    this.id = id
    Object.assign(this, model)
  }

  /**
   * Start an animation on the limbs in `usemask` (bit 15 is limb 0), as SCUMM's costumeDecodeData does.
   */
  decodeData (state: CostumeState, facing: number, frame: number, usemask: number): void {
    var anim = newDirToOldDir(facing) + frame * 4
    if (anim > this.numAnim) return
    var entries = this.anims[anim]
    if (!entries) return
    for (var e of entries) {
      if (!((usemask >>> (15 - e.limb)) & 1)) continue
      var i = e.limb
      switch (e.k) {
        case 'hide':
          state.curpos[i] = 0xFFFF
          state.start[i] = 0
          state.frame[i] = anim
          break
        case 'start': state.stopped &= ~(1 << i); break
        case 'stop': state.stopped |= 1 << i; break
        default:
          state.curpos[i] = state.start[i] = e.start
          state.end[i] = e.end
          if (e.once) state.curpos[i] |= 0x8000
          state.frame[i] = anim
      }
    }
  }

  /** Step every limb's animation on. Returns whether any limb changed picture. */
  increaseAnims (state: CostumeState): boolean {
    var changed = false
    for (var i = 0; i < 16; i++) {
      if (state.curpos[i] !== 0xFFFF) changed = this.increaseAnim(state, i) || changed
    }
    return changed
  }

  increaseAnim (state: CostumeState, slot: number): boolean {
    var highflag = state.curpos[slot] & 0x8000
    var i = state.curpos[slot] & 0x7FFF
    var end = state.end[slot]
    var code = this.cmds[i] & 0x7F
    for (var guard = 0; guard < 1000; guard++) {
      if (!highflag) {
        if (i++ >= end) i = state.start[slot]
      } else if (i !== end) {
        i++
      }
      var nc = this.cmds[i]
      if (nc === 0x7C) {
        state.animCounter++
        if (state.start[slot] !== end) continue
      } else if (nc === 0x78) {
        state.soundCounter++
        if (state.start[slot] !== end) continue
      }
      state.curpos[slot] = i | highflag
      return (this.cmds[i] & 0x7F) !== code
    }
    return false
  }

  /**
   * Draw an actor's costume into an indexed screen buffer.
   *
   * `target` has `pixels`, `width`, `height` and `masked(x, y)` (whether the z-plane hides the actor at a
   * screen pixel), and `shadow(color)` for colour 13. Returns the rectangle drawn, in screen coordinates.
   */
  draw (state: CostumeState, target: CostumeTarget, opts: CostumeDrawOptions): DrawnRect {
    var rect: DrawnRect = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    var xMove = 0
    var yMove = 0
    var toRight = newDirToOldDir(opts.facing) !== 0 || this.mirror
    for (var limb = 0; limb < 16; limb++) {
      var pos = state.curpos[limb]
      if (pos === 0xFFFF || (state.stopped & (1 << limb))) continue
      var code = this.cmds[pos & 0x7FFF] & 0x7F
      if (code === 0x7B) continue
      var c = this.limbCels[limb]?.[code]
      if (c === undefined) continue
      var cel = this.cels[c]
      var xmoveCur = xMove + cel.relX
      var ymoveCur = yMove + cel.relY
      xMove += cel.moveX
      yMove -= cel.moveY
      paintCel(cel, target, opts, xmoveCur, ymoveCur, toRight, this, rect)
    }
    return rect
  }
}

/**
 * Read a v5 COST block into a costume model. Offsets in the block are relative to two bytes in; everything an
 * animation can reach is resolved: its commands, and the cel each limb shows for each command.
 */
function costumeModel (block: Uint8Array): CostumeModel {
  var d = block
  var base = 2
  var numAnim = d[base + 6]
  var format = d[base + 7] & 0x7F
  var numColors = format === 0x59 ? 32 : 16
  var at = base + 8 + numColors
  var animCmds = base + u16(d, at)
  var frameOffsets = at + 2
  var dataOffsets = at + 34
  var model: CostumeModel = {
    numAnim,
    mirror: (d[base + 7] & 0x80) !== 0,
    palette: Array.from(d.subarray(base + 8, base + 8 + numColors)),
    cmds: [],
    anims: [],
    limbCels: [],
    cels: []
  }
  var maxCmd = 0
  var limbRanges: Array<Array<[number, number]>> = []
  for (var anim = 0; anim <= numAnim; anim++) {
    var off = u16(d, dataOffsets + anim * 2)
    if (!off) {
      model.anims.push(null)
      continue
    }
    var r = base + off
    var mask = u16(d, r)
    r += 2
    var entries: AnimEntry[] = []
    for (var limb = 0; mask; limb++, mask = (mask << 1) & 0xFFFF) {
      if (!(mask & 0x8000)) continue
      var j = u16(d, r)
      r += 2
      if (j === 0xFFFF) {
        entries.push({ limb, k: 'hide' })
        continue
      }
      var extra = d[r++]
      var cmd = d[animCmds + j]
      if (cmd === 0x7A) entries.push({ limb, k: 'start' })
      else if (cmd === 0x79) entries.push({ limb, k: 'stop' })
      else {
        var end = j + (extra & 0x7F)
        entries.push({ limb, k: 'pos', start: j, end, once: !!(extra & 0x80) })
        maxCmd = Math.max(maxCmd, end)
        ;(limbRanges[limb] = limbRanges[limb] || []).push([j, end])
      }
    }
    model.anims.push(entries)
  }
  for (var i = 0; i <= maxCmd; i++) model.cmds.push(d[animCmds + i])

  // Cels: decode each once, and map each limb's command codes to them
  var celIndex = new Map()
  var shr = numColors === 32 ? 3 : 4
  var cmask = numColors === 32 ? 7 : 15
  for (limb = 0; limb < 16; limb++) {
    var ranges = limbRanges[limb]
    if (!ranges) continue
    var frameptr = base + u16(d, frameOffsets + limb * 2)
    var cels: Record<number, number> = {}
    for (var [from, to] of ranges) {
      for (i = from; i <= to; i++) {
        var code = model.cmds[i] & 0x7F
        if (code === 0x7B || cels[code] !== undefined) continue
        var celAt = base + u16(d, frameptr + code * 2)
        if (celAt + 12 > d.length) continue
        if (!celIndex.has(celAt)) {
          celIndex.set(celAt, model.cels.length)
          model.cels.push(decodeCel(d, celAt, shr, cmask))
        }
        var index = celIndex.get(celAt)
        if (index !== undefined) cels[code] = index
      }
    }
    model.limbCels[limb] = cels
  }
  return model
}

function decodeCel (d: Uint8Array, offset: number, shr: number, mask: number): Cel {
  var width = u16(d, offset)
  var height = u16(d, offset + 2)
  var cel = {
    width,
    height,
    relX: s16(d, offset + 4),
    relY: s16(d, offset + 6),
    moveX: s16(d, offset + 8),
    moveY: s16(d, offset + 10),
    pixels: new Uint8Array(width * height)
  }
  var at = offset + 12
  var n = 0
  var total = width * height
  while (n < total && at < d.length) {
    var b = d[at++]
    var color = b >> shr
    var len = b & mask
    if (!len) len = d[at++]
    while (len-- > 0 && n < total) cel.pixels[n++] = color
  }
  return cel
}

function paintCel (cel: Cel, target: CostumeTarget, opts: CostumeDrawOptions, xmoveCur: number, ymoveCur: number, toRight: boolean, costume: Costume, rect: DrawnRect): void {
  var scaleX = opts.scaleX
  var scaleY = opts.scaleY
  var scaled = scaleX !== 0xFF || scaleY !== 0xFF
  var x = opts.x
  var y = opts.y
  var startX: number, startY: number
  var j: number, i: number
  if (scaled) {
    var xStep = -1
    if (xmoveCur < 0) {
      xmoveCur = -xmoveCur
      xStep = 1
    }
    if (toRight) {
      startX = j = (128 - xmoveCur) & 0xFF
      for (i = 0; i < xmoveCur; i++) if (SCALE_TABLE[j++ & 0xFF] < scaleX) x -= xStep
    } else {
      startX = j = (128 + xmoveCur) & 0xFF
      for (i = 0; i < xmoveCur; i++) if (SCALE_TABLE[j-- & 0xFF] < scaleX) x += xStep
    }
    var yStep = -1
    if (ymoveCur < 0) {
      ymoveCur = -ymoveCur
      yStep = 1
    }
    startY = j = (128 - ymoveCur) & 0xFF
    for (i = 0; i < ymoveCur; i++) if (SCALE_TABLE[j++ & 0xFF] < scaleY) y -= yStep
  } else {
    if (!toRight) xmoveCur = -xmoveCur
    x += xmoveCur
    y += ymoveCur
    startX = startY = 128
  }

  var step = toRight ? 1 : -1
  var sxi = startX
  var palette = opts.palette
  var w = target.width
  var h = target.height
  var px = target.pixels
  for (var col = 0; col < cel.width; col++) {
    if (x >= 0 && x < w) {
      var yy = y
      var syi = startY
      var src = col * cel.height
      for (var row = 0; row < cel.height; row++) {
        if (scaleY === 0xFF || SCALE_TABLE[syi++ & 0xFF] < scaleY) {
          var color = cel.pixels[src + row]
          if (yy >= 0 && yy < h) {
            // The rectangle covers the whole cel, as SCUMM's does, for finding actors under the mouse
            if (x < rect.left) rect.left = x
            if (x > rect.right) rect.right = x
            if (yy < rect.top) rect.top = yy
            if (yy > rect.bottom) rect.bottom = yy
            if (color && !target.masked(x, yy)) {
              var pcolor = palette[color]
              if (pcolor === 255 || pcolor === undefined) pcolor = costume.palette[color]
              var at = yy * w + x
              if (opts.shadowMode & 0x20) pcolor = target.shadow(px[at])
              else if (pcolor === 13) pcolor = target.shadow(px[at])
              px[at] = pcolor
            }
          }
          yy++
        }
      }
    }
    if (scaleX === 0xFF || SCALE_TABLE[sxi] < scaleX) x += step
    sxi = (sxi + step) & 0xFF
  }
}

export { Costume, CostumeState, costumeModel, newDirToOldDir, oldDirToNewDir }
