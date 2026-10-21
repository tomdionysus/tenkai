// PNG files for the checks, on Tenkai's PNG: read 8-bit grey, RGB, palette and RGBA pictures, write RGB ones. A
// palette picture is read as its numbers (the exporters' sheets of colour numbers, 255 clear).
import fs from 'fs'
import zlib from 'zlib'
import { PNG } from '../../../../index.ts'

/** A PNG read: its pixels' bytes, filters undone, and its tRNS chunk. */
export interface PngRead {
  width: number
  height: number
  channels: number
  type: number
  data: Uint8Array
  trns: Uint8Array | null
}

/** A picture of colour numbers, -1 clear. */
export interface PngNumbers {
  width: number
  height: number
  pixels: Int16Array
}

export class Png {
  /** { width, height, channels, type, data (Uint8Array, rows of pixels, filters undone), trns } */
  static read (path: string): PngRead {
    const p = PNG.decode(fs.readFileSync(path), zlib.inflateSync)
    return { width: p.width, height: p.height, channels: p.channels, type: p.type, data: p.data, trns: p.transparency }
  }

  /**
   * A picture of colour numbers, -1 clear: a palette picture's numbers (clear where tRNS makes them so), or a grey
   * picture's levels over `scale` (clear where its alpha is under 128).
   */
  static numbers (path: string, scale = 8): PngNumbers {
    const png = Png.read(path)
    const n = png.width * png.height
    const pixels = new Int16Array(n)
    for (let i = 0; i < n; i++) {
      const o = i * png.channels
      if (png.type === 3) {
        const v = png.data[i]
        pixels[i] = png.trns && v < png.trns.length && png.trns[v] < 128 ? -1 : v
      } else {
        const alpha = png.channels === 4 ? png.data[o + 3] : png.channels === 2 ? png.data[o + 1] : 255
        pixels[i] = alpha < 128 ? -1 : Math.round(png.data[o] / scale)
      }
    }
    return { width: png.width, height: png.height, pixels }
  }

  /** An RGB picture written: `rgb` is width x height x 3 bytes. */
  static write (path: string, width: number, height: number, rgb: Uint8Array): void {
    fs.writeFileSync(path, PNG.encode({ width, height, channels: 3, data: rgb }, zlib.deflateSync))
  }
}
