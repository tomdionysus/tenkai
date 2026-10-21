/**
 * PNG files read and written without a library, exactly: 8-bit grey, grey with alpha, RGB, RGBA and palette
 * pictures, their values as stored (no colour management, which matters where grey values are palette numbers or
 * plane bits). The zlib part is given from outside: Node's `zlib.inflateSync` and `deflateSync` make `decode` and
 * `encode` return at once; the browser's `PNG.inflate` and `PNG.deflate` (streams) make them return promises.
 *
 * @example
import zlib from 'zlib'
const image = PNG.decode(fs.readFileSync('a.png'), zlib.inflateSync)   // { width, height, channels, type, data, palette, transparency }
fs.writeFileSync('b.png', PNG.encode({ width, height, channels: 4, data: rgba }, zlib.deflateSync))
// in a page:
const image = await PNG.decode(bytes, PNG.inflate)
 */
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }
const TYPES = { 1: 0, 2: 4, 3: 2, 4: 6 }
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]

let CRC = null
function crc32 (bytes) {
  if (!CRC) {
    CRC = new Int32Array(256)
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c }
  }
  let c = -1
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

function chunk (type, data) {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

function concat (parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** The rows' filters undone (filter method 0) */
function unfilter (raw, width, height, channels) {
  const stride = width * channels
  const out = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = y * (stride + 1) + 1
    const cur = y * stride
    const prev = cur - stride
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[cur + x - channels] : 0
      const b = y ? out[prev + x] : 0
      const c = y && x >= channels ? out[prev + x - channels] : 0
      let v = raw[line + x]
      switch (filter) {
        case 1: v += a; break
        case 2: v += b; break
        case 3: v += (a + b) >> 1; break
        case 4: {
          const p = a + b - c
          const pa = Math.abs(p - a)
          const pb = Math.abs(p - b)
          const pc = Math.abs(p - c)
          v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
          break
        }
      }
      out[cur + x] = v & 0xff
    }
  }
  return out
}

class PNG {
  /**
   * A PNG's pixels: `{ width, height, channels, type, data, palette, transparency }`. `data` holds the rows one after
   * another, `channels` bytes a pixel (1 grey or palette number, 2 grey and alpha, 3 RGB, 4 RGBA); `type` is the
   * file's colour type (3 a palette picture, its colours in `palette`, RGB triples); `transparency` the tRNS chunk
   * (a palette picture's alpha an entry) or null. 8-bit, non-interlaced pictures only.
   * @param {Uint8Array} bytes The file
   * @param {function} inflate `inflate(bytes)`: the zlib data decompressed, at once or as a promise
   * @returns {object|Promise<object>} The image, or a promise of it when `inflate` gives one
   */
  static decode (bytes, inflate) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let width = 0, height = 0, type = 0, palette = null, transparency = null
    const idat = []
    for (let p = 8; p + 8 <= bytes.length;) {
      const len = view.getUint32(p)
      const tag = String.fromCharCode(bytes[p + 4], bytes[p + 5], bytes[p + 6], bytes[p + 7])
      const body = bytes.subarray(p + 8, p + 8 + len)
      if (tag === 'IHDR') {
        width = view.getUint32(p + 8)
        height = view.getUint32(p + 12)
        type = body[9]
        if (body[8] !== 8 || CHANNELS[type] === undefined || body[12] !== 0) throw new Error('only 8-bit non-interlaced PNGs')
      } else if (tag === 'IDAT') idat.push(body)
      else if (tag === 'PLTE') palette = Uint8Array.from(body)
      else if (tag === 'tRNS') transparency = Uint8Array.from(body)
      p += 12 + len
    }
    const channels = CHANNELS[type]
    const image = (raw) => ({ width, height, channels, type, data: unfilter(raw, width, height, channels), palette, transparency })
    const raw = inflate(concat(idat))
    return typeof raw.then === 'function' ? raw.then(image) : image(raw)
  }

  /**
   * A PNG file from pixels: `{ width, height, channels, data }` (rows one after another, `channels` bytes a pixel: 1
   * grey, 2 grey and alpha, 3 RGB, 4 RGBA), or a palette picture with `palette` (RGB triples) and one byte a pixel,
   * and `transparency` (alpha an entry, or the one entry that is clear). Rows are written unfiltered.
   * @param {object} image
   * @param {function} deflate `deflate(bytes)`: the rows compressed, at once or as a promise
   * @returns {Uint8Array|Promise<Uint8Array>} The file, or a promise of it when `deflate` gives one
   */
  static encode (image, deflate) {
    const { width, height, data } = image
    const indexed = !!image.palette
    const channels = indexed ? 1 : image.channels || 4
    const stride = width * channels
    const raw = new Uint8Array((stride + 1) * height)
    for (let y = 0; y < height; y++) raw.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
    const ihdr = new Uint8Array(13)
    const hv = new DataView(ihdr.buffer)
    hv.setUint32(0, width)
    hv.setUint32(4, height)
    ihdr[8] = 8
    ihdr[9] = indexed ? 3 : TYPES[channels]
    const parts = [Uint8Array.from(SIGNATURE), chunk('IHDR', ihdr)]
    if (indexed) {
      parts.push(chunk('PLTE', Uint8Array.from(image.palette)))
      if (typeof image.transparency === 'number') {
        const t = new Uint8Array(image.transparency + 1).fill(255)
        t[image.transparency] = 0
        parts.push(chunk('tRNS', t))
      } else if (image.transparency) parts.push(chunk('tRNS', Uint8Array.from(image.transparency)))
    }
    const file = (compressed) => concat([...parts, chunk('IDAT', compressed), chunk('IEND', new Uint8Array(0))])
    const compressed = deflate(raw)
    return typeof compressed.then === 'function' ? compressed.then(file) : file(compressed)
  }

  /** zlib data decompressed by the browser's own decompressor (a promise). */
  static async inflate (bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }

  /** Bytes compressed as zlib data by the browser's own compressor (a promise). */
  static async deflate (bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
}

export default PNG
