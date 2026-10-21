// The factory window's art, baked from the original's own screen (reference/factory/, shot in the emulator without
// the pointer): the window's background as palette numbers with the parts the remake draws cleared (the caption's
// text, the picture, the strip's icons), its palettes by band (the gold top, the picture's band whose colours 1-15
// are each item's own, the game palette under it), and the buttons and arrows held down, each as a small picture
// over the background. The window is the original's mix of CHOAM.CPS and drawing; matching its look, not its
// making (notes: match visuals).
//
//   node local/duneii/tools/bake-factory.mjs      (writes remake/data/factory/)

import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ref = path.join(root, 'reference/factory')
const out = path.join(root, 'remake/data/factory')
fs.mkdirSync(out, { recursive: true })

class Png {
  static read (file) {
    const b = fs.readFileSync(file)
    let o = 8
    let w, h, ct
    const idat = []
    while (o < b.length) {
      const n = b.readUInt32BE(o)
      const t = b.toString('ascii', o + 4, o + 8)
      const d = b.subarray(o + 8, o + 8 + n)
      if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9] }
      if (t === 'IDAT') idat.push(d)
      o += 12 + n
    }
    const r = zlib.inflateSync(Buffer.concat(idat))
    const bpp = ct === 6 ? 4 : 3
    const s = w * bpp
    const p = Buffer.alloc(w * h * bpp)
    for (let y = 0; y < h; y++) {
      const f = r[y * (s + 1)]
      for (let x = 0; x < s; x++) {
        const a = x >= bpp ? p[y * s + x - bpp] : 0
        const u = y ? p[(y - 1) * s + x] : 0
        const c = x >= bpp && y ? p[(y - 1) * s + x - bpp] : 0
        let v = r[y * (s + 1) + 1 + x]
        if (f === 1) v += a
        else if (f === 2) v += u
        else if (f === 3) v += (a + u) >> 1
        else if (f === 4) {
          const q = a + u - c
          const pa = Math.abs(q - a)
          const pb = Math.abs(q - u)
          const pc = Math.abs(q - c)
          v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c
        }
        p[y * s + x] = v & 255
      }
    }
    return { w, h, bpp, p }
  }

  /** Palette numbers as grey (number * 8), clear where -1, as the exporter's .index.png files. */
  static writeNumbers (file, w, h, numbers) {
    const raw = Buffer.alloc(h * (w * 4 + 1))
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = numbers[y * w + x]
        const d = y * (w * 4 + 1) + 1 + x * 4
        raw[d] = raw[d + 1] = raw[d + 2] = v < 0 ? 0 : v * 8
        raw[d + 3] = v < 0 ? 0 : 255
      }
    }
    const crc = (buf) => {
      let c = ~0
      for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 }
      return ~c >>> 0
    }
    const chunk = (t, d) => {
      const l = Buffer.alloc(4); l.writeUInt32BE(d.length)
      const td = Buffer.concat([Buffer.from(t), d])
      const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
      return Buffer.concat([l, td, c])
    }
    const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6
    fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
  }
}

class Capture {
  constructor (name, palettes) {
    this.image = Png.read(path.join(ref, name + '.png'))
    this.palettes = JSON.parse(fs.readFileSync(path.join(ref, palettes + '.json'), 'utf8'))
  }

  rgb (x, y) {
    const o = (y * this.image.w + x) * this.image.bpp
    return [0, 1, 2].map((i) => (this.image.p[o + i] >> 4).toString(16)).join('')
  }

  /** A pixel's palette number on its line, preferring the given range of entries. */
  number (x, y, prefer = [0, 32]) {
    const pal = this.palettes[y]
    const c = this.rgb(x, y)
    for (let i = prefer[0]; i < prefer[1]; i++) if (pal[i] === c) return i
    return pal.indexOf(c)
  }
}

const BANDS = { top: 42, picture: 174 }
const PICTURE = { x: 112, y: 48, width: 184, height: 112 }
const CAPTION = { x: 111, y: 21, width: 186, height: 15, fill: 29 }
const STRIP = { x: 48, y: 175 }

const clean = new Capture('clean-windtrap', 'clean-windtrap')
const prefer = (y) => (y >= BANDS.top && y < BANDS.picture ? [16, 32] : [0, 32])
const bg = new Array(320 * 200)
for (let y = 0; y < 200; y++) {
  for (let x = 0; x < 320; x++) {
    let v = clean.number(x, y, prefer(y))
    if (v === 0 && y >= BANDS.top && y < BANDS.picture) v = 0
    const inPicture = x >= PICTURE.x && x < PICTURE.x + PICTURE.width && y >= PICTURE.y && y < PICTURE.y + PICTURE.height
    const inCaption = x >= CAPTION.x && x < CAPTION.x + CAPTION.width && y >= CAPTION.y && y < CAPTION.y + CAPTION.height
    if (inPicture) v = 0
    else if (inCaption && v === 0) v = CAPTION.fill
    else if (x >= STRIP.x && y >= STRIP.y) v = 0
    bg[y * 320 + x] = v
  }
}
Png.writeNumbers(path.join(out, 'background.index.png'), 320, 200, bg)

// The buttons held down: the pixels that differ from the clean window, as a picture over it
const overlays = {}
for (const [name, base] of [['buildthis', 'clean-windtrap'], ['resume', 'clean-windtrap'], ['right-arrow', 'clean-concrete'], ['left-arrow', 'clean-concrete']]) {
  const down = new Capture('down-' + name, base)
  const up = new Capture(base, base)
  let x0 = 320, y0 = 200, x1 = -1, y1 = -1
  for (let y = 0; y < 200; y++) {
    for (let x = 0; x < 320; x++) {
      if (down.rgb(x, y) === up.rgb(x, y)) continue
      // Only the control itself: the arrows in the strip's first 48 pixels, the buttons on their row
      if (name.endsWith('arrow') ? (x >= STRIP.x || y < STRIP.y) : (y < 160 || y >= STRIP.y)) continue
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
    }
  }
  const w = x1 - x0 + 1
  const h = y1 - y0 + 1
  const px = []
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px.push(down.number(x, y, prefer(y)))
  Png.writeNumbers(path.join(out, name + '-down.index.png'), w, h, px)
  overlays[name] = { x: x0, y: y0, width: w, height: h, picture: name + '-down.index.png' }
}

const css = (list) => list.map((c) => '#' + c.split('').map((h) => h + h).join(''))
fs.writeFileSync(path.join(out, 'factory.json'), JSON.stringify({
  note: 'Baked from the original in the emulator (reference/factory); tools/bake-factory.mjs',
  palettes: [
    { from: 0, colours: css(clean.palettes[0]) },
    { from: 18, colours: css(clean.palettes[18]) },
    { from: BANDS.top, colours: css(clean.palettes[BANDS.top]), itemColours: [1, 15] },
    { from: BANDS.picture, colours: css(clean.palettes[BANDS.picture]) }
  ],
  picture: PICTURE,
  caption: CAPTION,
  strip: { x: STRIP.x, y: STRIP.y + 1, step: 40, slots: 7, frame: 6 },
  buttons: {
    buildthis: Object.assign({ hit: { x: 88, y: 161, width: 118, height: 13 } }, overlays.buildthis),
    resume: Object.assign({ hit: { x: 208, y: 161, width: 112, height: 13 } }, overlays.resume),
    left: Object.assign({ hit: { x: 0, y: 176, width: 24, height: 24 } }, overlays['left-arrow']),
    right: Object.assign({ hit: { x: 24, y: 176, width: 24, height: 24 } }, overlays['right-arrow'])
  }
}, null, 1) + '\n')
console.log('baked', JSON.stringify(overlays))
