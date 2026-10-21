// PNG files for the exporters: writes 8-bit RGBA, reads the emulator's 8-bit RGB shots.
import fs from 'fs'
import zlib from 'zlib'

export class Png {
  static crcTable () {
    if (!Png.table) {
      Png.table = new Uint32Array(256)
      for (let n = 0; n < 256; n++) {
        let c = n
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
        Png.table[n] = c >>> 0
      }
    }
    return Png.table
  }

  static crc (buf) {
    const t = Png.crcTable()
    let c = 0xffffffff
    for (const b of buf) c = t[(c ^ b) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }

  static chunk (type, data) {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(Png.crc(td))
    return Buffer.concat([len, td, crc])
  }

  /** Writes w x h RGBA pixels (a Uint8Array of w * h * 4). */
  static write (path, w, h, rgba) {
    const raw = Buffer.alloc((w * 4 + 1) * h)
    for (let y = 0; y < h; y++) {
      raw[y * (w * 4 + 1)] = 0
      Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1)
    }
    const ihdr = Buffer.alloc(13)
    ihdr.writeUInt32BE(w, 0)
    ihdr.writeUInt32BE(h, 4)
    ihdr[8] = 8; ihdr[9] = 6
    fs.writeFileSync(path, Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Png.chunk('IHDR', ihdr), Png.chunk('IDAT', zlib.deflateSync(raw)), Png.chunk('IEND', Buffer.alloc(0))
    ]))
  }

  /**
   * Reads an unfiltered 8-bit RGB or RGBA picture (an emulator shot, or one of `write`'s): { w, h, pixel(x, y) as
   * 'rrggbb', rgba(x, y) as [r, g, b, a] }.
   */
  static read (path) {
    const b = fs.readFileSync(path)
    let at = 8; let w = 0; let h = 0; let size = 3
    const parts = []
    while (at < b.length) {
      const len = b.readUInt32BE(at); const type = b.toString('ascii', at + 4, at + 8)
      if (type === 'IHDR') { w = b.readUInt32BE(at + 8); h = b.readUInt32BE(at + 12); size = b[at + 17] === 6 ? 4 : 3 }
      if (type === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + len))
      at += 12 + len
    }
    const raw = zlib.inflateSync(Buffer.concat(parts))
    return {
      w,
      h,
      pixel (x, y) { const o = y * (w * size + 1) + 1 + x * size; return (raw[o] << 16 | raw[o + 1] << 8 | raw[o + 2]).toString(16).padStart(6, '0') },
      rgba (x, y) { const o = y * (w * size + 1) + 1 + x * size; return [raw[o], raw[o + 1], raw[o + 2], size === 4 ? raw[o + 3] : 255] }
    }
  }
}
