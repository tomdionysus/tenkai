// Reads the emulator's PNGs (8-bit RGB) on Tenkai's PNG: { w, h, pixel(x, y) as 'rrggbb' }.
import fs from 'fs'
import zlib from 'zlib'
import { PNG } from '../../../../index.ts'

/** An emulator's picture: its size and each pixel as 'rrggbb'. */
export interface PngPixels {
  w: number
  h: number
  pixel (x: number, y: number): string
}

export class Png {
  static read (path: string): PngPixels {
    const p = PNG.decode(fs.readFileSync(path), zlib.inflateSync)
    const { width: w, height: h, channels, data } = p
    return { w, h, pixel (x: number, y: number) { const o = (y * w + x) * channels; return (data[o] << 16 | data[o + 1] << 8 | data[o + 2]).toString(16).padStart(6, '0') } }
  }
}
