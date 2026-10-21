// The game's sprite sheet made from the art: assets/sprite.png has its tiles boxed by grey grid lines, which show
// as hairlines round a sprite drawn rotated or at a fraction of a pixel (the browser samples a texel past the
// tile's edge). This erases the grid lines, leaving transparency between the tiles, and writes data/sprites.png,
// which src/sprites.js cuts with the same offsets and spacing.
//
//   node tools/sheet.mjs
import fs from 'fs'
import zlib from 'zlib'

const FROM = new URL('../assets/sprite.png', import.meta.url)
const TO = new URL('../data/sprites.png', import.meta.url)
// The lines' grey, give or take a level or two
const GREY = [178, 178, 178]
const NEAR = 3

// Each boxed grid: where its first tile is, the tile size, the pixels between tiles, and how many tiles
const GRIDS = [
  { x: 1, y: 1, w: 64, h: 64, s: 2, cols: 3, rows: 1 }, // p38
  { x: 1, y: 67, w: 64, h: 64, s: 2, cols: 3, rows: 1 }, // zero
  { x: 100, y: 199, w: 98, h: 98, s: 1, cols: 3, rows: 1 }, // bomber
  { x: 1, y: 496, w: 32, h: 32, s: 1, cols: 12, rows: 1 }, // fighters
  { x: 414, y: 331, w: 64, h: 64, s: 2, cols: 1, rows: 3 }, // flash
  { x: 199, y: 67, w: 32, h: 32, s: 1, cols: 7, rows: 1 }, // shots
  { x: 199, y: 100, w: 32, h: 32, s: 1, cols: 6, rows: 1 }, // explosion, small
  { x: 1, y: 133, w: 64, h: 64, s: 2, cols: 7, rows: 1 }, // explosion, large
  { x: 1, y: 298, w: 64, h: 64, s: 1, cols: 3, rows: 1 }, // islands
  { x: 199, y: 298, w: 41, h: 197, s: 1, cols: 2, rows: 1 }, // battleship
  { x: 1, y: 364, w: 32, h: 98, s: 1, cols: 6, rows: 1 }, // submarine
  { x: 1, y: 463, w: 32, h: 32, s: 1, cols: 6, rows: 1 }, // power-ups
  { x: 199, y: 199, w: 98, h: 98, s: 1, cols: 1, rows: 1 } // the bomber's first box
]

function readPNG (file) {
  const bytes = fs.readFileSync(file)
  let at = 8
  let width, height, type
  const idat = []
  while (at < bytes.length) {
    const length = bytes.readUInt32BE(at)
    const kind = bytes.toString('ascii', at + 4, at + 8)
    const data = bytes.subarray(at + 8, at + 8 + length)
    if (kind === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9]; if (data[8] !== 8 || data[12]) throw new Error('only 8-bit non-interlaced PNGs') }
    if (kind === 'IDAT') idat.push(data)
    at += 12 + length
  }
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[type]
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const out = Buffer.alloc(width * height * 4)
  let prior = Buffer.alloc(stride)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)))
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0
      const b = prior[i]
      const c = i >= channels ? prior[i - channels] : 0
      let add = 0
      if (filter === 1) add = a
      else if (filter === 2) add = b
      else if (filter === 3) add = (a + b) >> 1
      else if (filter === 4) { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c }
      line[i] = (line[i] + add) & 255
    }
    for (let x = 0; x < width; x++) {
      const i = x * channels
      const o = (y * width + x) * 4
      if (channels >= 3) { out[o] = line[i]; out[o + 1] = line[i + 1]; out[o + 2] = line[i + 2]; out[o + 3] = channels === 4 ? line[i + 3] : 255 } else { out[o] = out[o + 1] = out[o + 2] = line[i]; out[o + 3] = channels === 2 ? line[i + 1] : 255 }
    }
    prior = line
  }
  return { width, height, data: out }
}

function crc32 (buf) {
  let crc = 0xFFFFFFFF
  for (let n = 0; n < buf.length; n++) {
    let c = (crc ^ buf[n]) & 0xFF
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xFFFFFFFF) >>> 0
}

function chunk (type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function writePNG (file, { width, height, data }) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}

const image = readPNG(FROM)
let erased = 0
const clear = (x, y) => {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return
  const o = (y * image.width + x) * 4
  if (image.data[o + 3] !== 255 || Math.abs(image.data[o] - GREY[0]) > NEAR || Math.abs(image.data[o + 1] - GREY[1]) > NEAR || Math.abs(image.data[o + 2] - GREY[2]) > NEAR) return
  image.data.fill(0, o, o + 4)
  erased++
}
for (const g of GRIDS) {
  const right = g.x + g.cols * (g.w + g.s) - 1
  const bottom = g.y + g.rows * (g.h + g.s) - 1
  // The lines between and round the tiles: a pixel before the first, and the last pixel of each gap
  for (let k = 0; k <= g.cols; k++) {
    const x = k === 0 ? g.x - 1 : g.x + k * (g.w + g.s) - 1
    for (let y = g.y - 1; y <= bottom; y++) clear(x, y)
  }
  for (let k = 0; k <= g.rows; k++) {
    const y = k === 0 ? g.y - 1 : g.y + k * (g.h + g.s) - 1
    for (let x = g.x - 1; x <= right; x++) clear(x, y)
  }
}
writePNG(TO, image)
console.log('data/sprites.png written,', erased, 'grid pixels erased')
