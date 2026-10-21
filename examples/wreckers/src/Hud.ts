// The HUD's gauges, drawn as the original draws them (notes/ui.md): the status LEDs for the generator, air and
// gravity, the lifeforce pulse, the self-destruct countdown and the long range scanner's animation.

import { IndexedSurface, Palette, FrameClock } from '../../../index.ts'
import type { PictureElement } from './Pictures.ts'

// The two palettes of the screen: A above line 135, B from it (a copper split)
const PALETTE_A = ['000', '000', 'ccc', '600', '00a', 'aaa', '888', '666', '00e', '080', '0a0', '820', 'c42', 'c80', 'ee0', 'eee']
const PALETTE_B = ['000', '00c', 'ccc', '600', '2a2', 'aaa', '888', '666', '024', '046', '268', '48a', 'c00', 'c80', '664', '242']

/** The HUD picture and the original's gauge graphics. */
export interface HudImages {
  hud: PictureElement
  leds: PictureElement
  lifeforce: PictureElement
  scanner: PictureElement
}

export class Hud {
  declare images: HudImages
  declare levels: number[]
  declare health: number
  declare countdown: number
  declare clock: FrameClock
  declare frame: number
  declare pulse: number
  declare dark: HTMLCanvasElement

  /**
   * @param images { hud, leds, lifeforce, scanner }: the HUD picture and the original's gauge graphics
   */
  constructor (images: HudImages) {
    this.images = images
    this.levels = [208, 208, 208]
    this.health = 255
    this.countdown = 0
    // The gauges' animation at the original's 50 frames a second
    this.clock = new FrameClock(50)
    this.frame = 0
    this.pulse = 0
    this.dark = this.countdownDark(images.hud)
  }

  // The countdown graphic (x 288-319, lines 111-154) with plane 0 cleared wherever plane 3 is set: colour c
  // becomes c & ~1 for c of 8 and up. The original starts with the graphic lit (plane 0 set) and darkens it from
  // the bottom a line at a time as the count goes on. The graphic is read as palette numbers (palette A above line
  // 135, B from it), remapped, and shown through the same palettes
  countdownDark (hud: PictureElement): HTMLCanvasElement {
    const a = Palette.fromCSS(PALETTE_A.map((c) => '#' + c))
    const b = Palette.fromCSS(PALETTE_B.map((c) => '#' + c))
    const split = 135 - 111
    const graphic = new IndexedSurface({ width: 32, height: 44, transparent: true })
    graphic.blit(IndexedSurface.fromImage(hud, a, { x: 288, y: 111, width: 32, height: split }))
    graphic.blit(IndexedSurface.fromImage(hud, b, { x: 288, y: 135, width: 32, height: 44 - split }), { dy: split })
    graphic.remap((c) => (c >= 8 ? c & ~1 : c))
    return graphic.toCanvas(a, { regions: [{ from: split, palette: b }] })
  }

  update (dt: number): void {
    for (let n = this.clock.frames(dt); n > 0; n--) {
      this.frame++
      this.pulse++
    }
  }

  draw (context: CanvasRenderingContext2D): void {
    this.drawLeds(context)
    this.drawLifeforce(context)
    this.drawCountdown(context)
    this.drawScanner(context)
  }

  // Three columns at x 224, 232 and 240 of 12 LEDs, 3 lines each, the lowest on lines 183-185: lit = level >> 4, the
  // bottom four red, the next orange, the top green; unlit dark red
  drawLeds (context: CanvasRenderingContext2D): void {
    this.levels.forEach((level, column) => {
      const lit = Math.min(12, level >> 4)
      for (let k = 0; k < 12; k++) {
        const pattern = k < lit ? Math.floor(k / 4) : 3
        context.drawImage(this.images.leds, pattern * 8, 0, 8, 3, 224 + column * 8, 183 - 3 * k, 8, 3)
      }
    })
  }

  // The pulse: a beat whose height A is health / 32 + 1 (0 when dead), traced from (269, 158): 9 - A
  // flat, A up, 2A down, A up, 9 - A flat, then a pause of 6. Sixteen points show at once, the start moving a
  // point a frame; the newest 5 light grey, then 5 grey, then 5 darker, the oldest erased.
  drawLifeforce (context: CanvasRenderingContext2D): void {
    context.drawImage(this.images.lifeforce, 256, 149)
    const a = this.health > 0 ? Math.floor(this.health / 32) + 1 : 0
    const path: Array<[number, number] | null> = []
    let x = 269
    let y = 158
    const step = (n: number, dx: number, dy: number) => { for (let i = 0; i < n; i++) { x += dx; y += dy; path.push([x, y]) } }
    step(9 - a, 1, 0)
    step(a, 1, -1)
    step(2 * a, 0, 1)
    step(a, 1, -1)
    step(9 - a, 1, 0)
    for (let i = 0; i < 6; i++) path.push(null)
    const colours = [PALETTE_B[6], PALETTE_B[5], PALETTE_B[2]].map((c) => '#' + c)
    for (let i = 1; i < 16; i++) {
      const p = path[(this.pulse + i) % path.length]
      if (!p) continue
      context.fillStyle = colours[Math.min(2, Math.floor((i - 1) / 5))]
      context.fillRect(p[0], p[1], 1, 1)
    }
  }

  // The countdown (x 288-319, up from line 154): one more line darkened every 80 seconds of the self-destruct
  drawCountdown (context: CanvasRenderingContext2D): void {
    const n = Math.min(44, this.countdown)
    if (n > 0) context.drawImage(this.dark, 0, 44 - n, 32, n, 288, 155 - n, 32, n)
  }

  // The long range scanner: 7 pictures at (176, 160), a step every 4 frames, 0 to 6 and back to 0
  drawScanner (context: CanvasRenderingContext2D): void {
    const sequence = [0, 1, 2, 3, 4, 5, 6, 0]
    const n = sequence[Math.floor(this.frame / 4) % sequence.length]
    context.drawImage(this.images.scanner, n * 32, 0, 32, 31, 176, 160, 32, 31)
  }
}
