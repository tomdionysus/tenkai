/**
 * SCUMM v5 images: a bitmap made of vertical strips eight pixels wide (SMAP), each compressed on its own
 * with one of several codecs, and up to four z-planes (ZP01 to ZP04), one bit per pixel, that say which
 * pixels stand in front of actors in each plane.
 */
import { findBlock, u16, u32 } from './resources.ts'
import type { Block } from './resources.ts'
import type { Image, MaskStrips } from './types.ts'

/** Sets a pixel of the strip being decoded: its x within the strip, y, colour, and whether the codec is transparent. */
type Put = (px: number, py: number, color: number, transp: boolean) => void

/**
 * Decode an image block (a room's IM00 or an object's IMxx) of `width` by `height` pixels.
 *
 * Returns `pixels`, palette indices row by row; `opaque`, 1 where a pixel was drawn (transparent strips
 * leave holes); `transparentStrips`, which strips used a transparent codec; and `masks[plane][strip]`,
 * each a row-by-row array of bytes, the high bit the leftmost pixel, or null for a strip with no mask data.
 */
function decodeImage (d: Uint8Array, image: Block, width: number, height: number, transparentColor: number, numZBuffer: number): Image {
  var strips = width >> 3
  var pixels = new Uint8Array(width * height)
  var opaque = new Uint8Array(width * height)
  var transparentStrips = new Uint8Array(strips)
  var smap = findBlock(d, image.data, image.end, 'SMAP')
  if (smap) {
    var smapLen = smap.end - smap.start
    for (var s = 0; s < strips; s++) {
      if (s * 4 + 8 >= smapLen) break
      var offset = u32(d, smap.start + s * 4 + 8)
      transparentStrips[s] = decodeStrip(d, smap.start + offset, pixels, opaque, width, s * 8, height, transparentColor) ? 1 : 0
    }
  }

  var masks: Array<MaskStrips | null> = []
  for (var p = 1; p < numZBuffer; p++) {
    var zp = findBlock(d, image.data, image.end, 'ZP0' + p)
    var planeMasks: MaskStrips = []
    for (s = 0; s < strips; s++) {
      var offs = zp ? u16(d, zp.start + s * 2 + 8) : 0
      planeMasks.push(offs && zp ? decodeMask(d, zp.start + offs, height) : null)
    }
    // A plane the image has no block for leaves the room's mask alone; an empty strip clears it
    masks[p] = zp ? planeMasks : null
  }
  return { width, height, pixels, opaque, transparentStrips, masks }
}

/** A run-length encoded mask strip: one byte per row. */
function decodeMask (d: Uint8Array, at: number, height: number): Uint8Array {
  var out = new Uint8Array(height)
  var y = 0
  while (y < height) {
    var b = d[at++]
    if (b & 0x80) {
      b &= 0x7F
      var c = d[at++]
      do { out[y++] = c } while (--b && y < height)
    } else {
      do { out[y++] = d[at++] } while (--b && y < height)
    }
  }
  return out
}

/**
 * Decode one strip, starting at its codec byte, into column `x` of a `pitch`-wide buffer. Returns whether
 * the codec is a transparent one.
 */
function decodeStrip (d: Uint8Array, at: number, dst: Uint8Array, opaque: Uint8Array, pitch: number, x: number, height: number, transparentColor: number): boolean {
  var code = d[at++]
  var shr = code % 10
  var mask = 0xFF >> (8 - shr)
  var put: Put = (px, py, color, transp) => {
    if (transp && color === transparentColor) return
    var i = py * pitch + x + px
    dst[i] = color
    opaque[i] = 1
  }

  if (code === 1) { drawRaw(d, at, put, height, false); return false }
  if (code >= 14 && code <= 18) { basic(d, at, put, height, false, true, shr, mask); return false }
  if (code >= 24 && code <= 28) { basic(d, at, put, height, false, false, shr, mask); return false }
  if (code >= 34 && code <= 38) { basic(d, at, put, height, true, true, shr, mask); return true }
  if (code >= 44 && code <= 48) { basic(d, at, put, height, true, false, shr, mask); return true }
  if ((code >= 64 && code <= 68) || (code >= 104 && code <= 108)) { majMin(d, at, put, height, false, shr); return false }
  if ((code >= 84 && code <= 88) || (code >= 124 && code <= 128)) { majMin(d, at, put, height, true, shr); return true }
  if (code === 149) { drawRaw(d, at, put, height, true); return true }
  console.warn('Unknown strip codec', code)
  return false
}

function drawRaw (d: Uint8Array, at: number, put: Put, height: number, transp: boolean): void {
  for (var y = 0; y < height; y++) {
    for (var x = 0; x < 8; x++) put(x, y, d[at++], transp)
  }
}

/**
 * The "zigzag" codecs: a bit stream where 0 repeats the colour, 10 reads a new colour of `shr` bits, 110
 * steps the colour by the current increment and 111 reverses the increment and steps. Vertical codecs fill
 * a column at a time; horizontal ones a row at a time.
 */
function basic (d: Uint8Array, at: number, put: Put, height: number, transp: boolean, vertical: boolean, shr: number, mask: number): void {
  var color = d[at++]
  var bits = d[at++]
  var cl = 8
  var inc = -1
  var fill = () => {
    if (cl <= 8) {
      bits |= d[at++] << cl
      cl += 8
    }
  }
  var readBit = () => {
    cl--
    var bit = bits & 1
    bits >>>= 1
    return bit
  }
  var step = () => {
    if (!readBit()) return
    if (!readBit()) {
      fill()
      color = bits & mask
      bits >>>= shr
      cl -= shr
      inc = -1
    } else if (!readBit()) {
      color = (color + inc) & 0xFF
    } else {
      inc = -inc
      color = (color + inc) & 0xFF
    }
  }
  if (vertical) {
    for (var x = 0; x < 8; x++) {
      for (var y = 0; y < height; y++) {
        fill()
        put(x, y, color, transp)
        step()
      }
    }
  } else {
    for (y = 0; y < height; y++) {
      for (x = 0; x < 8; x++) {
        fill()
        put(x, y, color, transp)
        step()
      }
    }
  }
}

/**
 * The "major-minor" codec: 0 repeats the colour; 10 reads a new colour; 11 then three bits is a step of
 * -4 to +3, where 0 instead starts a run of the same colour for the next eight bits' count.
 */
function majMin (d: Uint8Array, at: number, put: Put, height: number, transp: boolean, shift: number): void {
  var color = d[at]
  var bits = d[at + 1] | (d[at + 2] << 8)
  var numBits = 16
  at += 3
  var repeat = false
  var count = 0
  var read = (n: number) => {
    if (numBits <= 8) {
      bits |= d[at++] << numBits
      numBits += 8
    }
    var v = bits & ((1 << n) - 1)
    numBits -= n
    bits >>>= n
    return v
  }
  for (var y = 0; y < height; y++) {
    for (var x = 0; x < 8; x++) {
      put(x, y, color, transp)
      if (!repeat) {
        if (read(1)) {
          if (read(1)) {
            var diff = read(3) - 4
            if (diff) {
              color = (color + diff) & 0xFF
            } else {
              repeat = true
              count = read(8) - 1
            }
          } else {
            color = read(shift)
          }
        }
      } else if (--count === 0) {
        repeat = false
      }
    }
  }
}

export { decodeImage, decodeMask }
