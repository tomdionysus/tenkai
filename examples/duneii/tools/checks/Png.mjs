// Reads the emulator's PNGs (8-bit RGB, filter 0 on every row, as main.c writes them).
import fs from 'fs'
import zlib from 'zlib'

export class Png {
  static read (path) {
    const b = fs.readFileSync(path)
    let at = 8, w = 0, h = 0
    const parts = []
    while (at < b.length) {
      const len = b.readUInt32BE(at), type = b.toString('ascii', at + 4, at + 8)
      if (type === 'IHDR') { w = b.readUInt32BE(at + 8); h = b.readUInt32BE(at + 12) }
      if (type === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + len))
      at += 12 + len
    }
    const raw = zlib.inflateSync(Buffer.concat(parts))
    return { w, h, raw, pixel (x, y) { const o = y * (w * 3 + 1) + 1 + x * 3; return (raw[o] << 16 | raw[o + 1] << 8 | raw[o + 2]).toString(16).padStart(6, '0') } }
  }
}
