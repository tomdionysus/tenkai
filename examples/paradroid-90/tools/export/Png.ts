// PNG files for the export and the checks, on Tenkai's PNG: RGBA pictures written, RGB or RGBA ones read.
import fs from 'fs'
import zlib from 'zlib'
import { PNG } from '../../../../index.ts'

/** A PNG read: its size, and a pixel as hex or as [r, g, b, a]. */
export interface PngPicture {
  w: number
  h: number
  pixel (x: number, y: number): string
  rgba (x: number, y: number): [number, number, number, number]
}

export class Png {
  /** An RGBA picture written: `rgba` is w x h x 4 bytes. */
  static write (path: string, w: number, h: number, rgba: Uint8Array): void {
    fs.writeFileSync(path, PNG.encode({ width: w, height: h, channels: 4, data: rgba }, zlib.deflateSync))
  }

  /** An 8-bit RGB or RGBA picture: { w, h, pixel(x, y) as 'rrggbb', rgba(x, y) as [r, g, b, a] }. */
  static read (path: string): PngPicture {
    const p = PNG.decode(fs.readFileSync(path), zlib.inflateSync)
    const { width: w, height: h, channels: size, data } = p
    return {
      w,
      h,
      pixel (x: number, y: number): string { const o = (y * w + x) * size; return (data[o] << 16 | data[o + 1] << 8 | data[o + 2]).toString(16).padStart(6, '0') },
      rgba (x: number, y: number): [number, number, number, number] { const o = (y * w + x) * size; return [data[o], data[o + 1], data[o + 2], size === 4 ? data[o + 3] : 255] }
    }
  }
}
