// Reads the emulator's PNGs (8-bit RGB) on Tenkai's PNG: { w, h, pixel(x, y) as 'rrggbb' }.
import fs from 'fs'
import zlib from 'zlib'
import { PNG } from '../../../../index.js'

export class Png {
  static read (path) {
    const p = PNG.decode(fs.readFileSync(path), zlib.inflateSync)
    const { width: w, height: h, channels, data } = p
    return { w, h, pixel (x, y) { const o = (y * w + x) * channels; return (data[o] << 16 | data[o + 1] << 8 | data[o + 2]).toString(16).padStart(6, '0') } }
  }
}
