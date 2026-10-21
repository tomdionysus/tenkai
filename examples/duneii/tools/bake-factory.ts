// The factory window's art, baked from the original's own screen (reference/factory/, shot in the emulator without
// the pointer): the window's background as palette numbers with the parts the remake draws cleared (the caption's
// text, the picture, the strip's icons), its palettes by band (the gold top, the picture's band whose colours 1-15
// are each item's own, the game palette under it), and the buttons and arrows held down, each as a small picture
// over the background. The window is the original's mix of CHOAM.CPS and drawing; matching its look, not its
// making (notes: match visuals).
//
//   npx tsx tools/bake-factory.ts      (writes data/factory/)

import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { fileURLToPath } from 'url'
import { PNG } from '../../../index.ts'
import type { FactoryButton, FactoryLayout } from '../common/types.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ref = path.join(root, 'reference/factory')
const out = path.join(root, 'data/factory')
fs.mkdirSync(out, { recursive: true })

/** An 8-bit picture: its size, bytes a pixel, and the rows one after another. */
interface Picture {
  w: number
  h: number
  bpp: number
  p: Uint8Array
}

class Png {
  /** An 8-bit picture: { w, h, bpp (bytes a pixel), p (the rows one after another) }, on Tenkai's PNG. */
  static read (file: string): Picture {
    const png = PNG.decode(fs.readFileSync(file), zlib.inflateSync)
    return { w: png.width, h: png.height, bpp: png.channels, p: png.data }
  }

  /** Palette numbers as grey (number * 8), clear where -1, as the exporter's .index.png files. */
  static writeNumbers (file: string, w: number, h: number, numbers: number[]): void {
    const data = new Uint8Array(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      const v = numbers[i]
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v < 0 ? 0 : v * 8
      data[i * 4 + 3] = v < 0 ? 0 : 255
    }
    fs.writeFileSync(file, PNG.encode({ width: w, height: h, channels: 4, data }, zlib.deflateSync))
  }
}

class Capture {
  declare image: Picture
  /** Each line's palette, as the emulator writes it: 32 colours as 'rgb' */
  declare palettes: string[][]

  constructor (name: string, palettes: string) {
    this.image = Png.read(path.join(ref, name + '.png'))
    // The emulator's palettes file
    this.palettes = JSON.parse(fs.readFileSync(path.join(ref, palettes + '.json'), 'utf8')) as string[][]
  }

  rgb (x: number, y: number): string {
    const o = (y * this.image.w + x) * this.image.bpp
    return [0, 1, 2].map((i) => (this.image.p[o + i] >> 4).toString(16)).join('')
  }

  /** A pixel's palette number on its line, preferring the given range of entries. */
  number (x: number, y: number, prefer = [0, 32]): number {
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
const prefer = (y: number) => (y >= BANDS.top && y < BANDS.picture ? [16, 32] : [0, 32])
const bg: number[] = new Array(320 * 200)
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
const overlays: Record<string, Omit<FactoryButton, 'hit'>> = {}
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
  const px: number[] = []
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px.push(down.number(x, y, prefer(y)))
  Png.writeNumbers(path.join(out, name + '-down.index.png'), w, h, px)
  overlays[name] = { x: x0, y: y0, width: w, height: h, picture: name + '-down.index.png' }
}

const css = (list: string[]) => list.map((c) => '#' + c.split('').map((h) => h + h).join(''))
const layout: FactoryLayout = {
  note: 'Baked from the original in the emulator (reference/factory); tools/bake-factory.ts',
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
}
fs.writeFileSync(path.join(out, 'factory.json'), JSON.stringify(layout, null, 1) + '\n')
console.log('baked', JSON.stringify(overlays))
