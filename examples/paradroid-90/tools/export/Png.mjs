// PNG files for the export and the checks, on Tenkai's PNG: RGBA pictures written, RGB or RGBA ones read.
import fs from 'fs'
import zlib from 'zlib'
import { PNG } from '../../../../index.ts'

export class Png {
  /** An RGBA picture written: `rgba` is w x h x 4 bytes. */
  static write (path, w, h, rgba) {
    fs.writeFileSync(path, PNG.encode({ width: w, height: h, channels: 4, data: rgba }, zlib.deflateSync))
  }

  /** An 8-bit RGB or RGBA picture: { w, h, pixel(x, y) as 'rrggbb', rgba(x, y) as [r, g, b, a] }. */
  static read (path) {
    const p = PNG.decode(fs.readFileSync(path), zlib.inflateSync)
    const { width: w, height: h, channels: size, data } = p
    return {
      w,
      h,
      pixel (x, y) { const o = (y * w + x) * size; return (data[o] << 16 | data[o + 1] << 8 | data[o + 2]).toString(16).padStart(6, '0') },
      rgba (x, y) { const o = (y * w + x) * size; return [data[o], data[o + 1], data[o + 2], size === 4 ? data[o + 3] : 255] }
    }
  }
}
