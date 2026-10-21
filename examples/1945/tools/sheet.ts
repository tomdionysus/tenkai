// The game's sprite sheet made from the art: assets/sprite.png has its tiles boxed by grey grid lines, which show
// as hairlines round a sprite drawn rotated or at a fraction of a pixel (the browser samples a texel past the
// tile's edge). This erases the grid lines, leaving transparency between the tiles, and writes data/sprites.png,
// which src/sprites.ts cuts with the same offsets and spacing.
//
//   npx tsx tools/sheet.ts
import fs from 'fs'
import zlib from 'zlib'
import { PNG } from '../../../index.ts'

/** An RGBA picture: 4 bytes a pixel, the rows one after another. */
interface RGBA {
  width: number
  height: number
  data: Buffer
}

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

function readPNG (file: URL): RGBA {
  const p = PNG.decode(fs.readFileSync(file), zlib.inflateSync)
  if (p.channels === 4) return { width: p.width, height: p.height, data: Buffer.from(p.data.buffer, p.data.byteOffset, p.data.length) }
  // Other kinds as RGBA
  const out = Buffer.alloc(p.width * p.height * 4)
  for (let i = 0; i < p.width * p.height; i++) {
    const o = i * p.channels
    if (p.channels >= 3) { out[i * 4] = p.data[o]; out[i * 4 + 1] = p.data[o + 1]; out[i * 4 + 2] = p.data[o + 2]; out[i * 4 + 3] = p.channels === 4 ? p.data[o + 3] : 255 } else { out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = p.data[o]; out[i * 4 + 3] = p.channels === 2 ? p.data[o + 1] : 255 }
  }
  return { width: p.width, height: p.height, data: out }
}

function writePNG (file: URL, { width, height, data }: RGBA): void {
  fs.writeFileSync(file, PNG.encode({ width, height, channels: 4, data }, zlib.deflateSync))
}

const image = readPNG(FROM)
let erased = 0
const clear = (x: number, y: number): void => {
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
