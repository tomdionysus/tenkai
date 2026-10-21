// PNG files for the checks, without libraries: read 8-bit grey, RGB, palette and RGBA pictures (any row filter), and
// write RGB ones. A palette picture is read as its numbers (the exporters' sheets of colour numbers, 255 clear).
import fs from 'fs'
import zlib from 'zlib'

const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

export class Png {
  /** { width, height, channels, type, data (Uint8Array, rows of pixels, filters undone), trns } */
  static read (path) {
    const b = fs.readFileSync(path)
    let at = 8
    let width = 0
    let height = 0
    let type = 0
    let trns = null
    const parts = []
    while (at < b.length) {
      const len = b.readUInt32BE(at)
      const tag = b.toString('ascii', at + 4, at + 8)
      const body = b.subarray(at + 8, at + 8 + len)
      if (tag === 'IHDR') {
        width = body.readUInt32BE(0)
        height = body.readUInt32BE(4)
        if (body[8] !== 8) throw new Error(path + ': only 8-bit pictures')
        type = body[9]
      } else if (tag === 'IDAT') parts.push(body)
      else if (tag === 'tRNS') trns = Uint8Array.from(body)
      at += 12 + len
    }
    const channels = CHANNELS[type]
    const raw = zlib.inflateSync(Buffer.concat(parts))
    const stride = width * channels
    const data = new Uint8Array(stride * height)
    for (let y = 0; y < height; y++) {
      const filter = raw[y * (stride + 1)]
      const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
      for (let x = 0; x < stride; x++) {
        const a = x >= channels ? data[y * stride + x - channels] : 0
        const up = y > 0 ? data[(y - 1) * stride + x] : 0
        const c = x >= channels && y > 0 ? data[(y - 1) * stride + x - channels] : 0
        let v = row[x]
        switch (filter) {
          case 1: v += a; break
          case 2: v += up; break
          case 3: v += (a + up) >> 1; break
          case 4: {
            const p = a + up - c
            const pa = Math.abs(p - a)
            const pb = Math.abs(p - up)
            const pc = Math.abs(p - c)
            v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c
            break
          }
        }
        data[y * stride + x] = v & 255
      }
    }
    return { width, height, channels, type, data, trns }
  }

  /**
   * A picture of colour numbers, -1 clear: a palette picture's numbers (clear where tRNS makes them so), or a grey
   * picture's levels over `scale` (clear where its alpha is under 128).
   */
  static numbers (path, scale = 8) {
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
  static write (path, width, height, rgb) {
    const rows = Buffer.alloc((width * 3 + 1) * height)
    for (let y = 0; y < height; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * width * 3, width * 3).copy(rows, y * (width * 3 + 1) + 1)
    const chunk = (tag, body) => {
      const head = Buffer.alloc(8)
      head.writeUInt32BE(body.length, 0)
      head.write(tag, 4, 'ascii')
      const crc = Buffer.alloc(4)
      crc.writeUInt32BE(zlib.crc32(Buffer.concat([Buffer.from(tag, 'ascii'), body])) >>> 0, 0)
      return Buffer.concat([head, body, crc])
    }
    const ihdr = Buffer.alloc(13)
    ihdr.writeUInt32BE(width, 0)
    ihdr.writeUInt32BE(height, 4)
    ihdr[8] = 8
    ihdr[9] = 2
    fs.writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
  }
}
