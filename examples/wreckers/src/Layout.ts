// The page's layout for any window size. The station view fills the window, the officer in the middle of what the
// panel leaves; the original's 320 x 200 screen is a block centred in the window at its own size (Tenkai's engine
// fits it: its `block` option, 3 screen pixels to a game pixel, less only when the window is too small), where the
// static screens are drawn (the commander
// screen, the consoles, the station map, the terminals, the factory desk, the letter, the front end); the HUD's
// panel (the bottom of the original's frame, without the frame round the view) sits at the bottom of the window,
// split where the droid slots meet the scanner: the lifeforce, slots and ticker at the left corner, the scanner,
// gauges and their arm at the right (the pipes that crossed the seam taken out).
//
// Coordinates are the block's (the original's pointer coordinates): the window's top left is (-x, -y).

import PixelRegions from '../../../tools/amiga/js/PixelRegions.ts'
import type { MapPoint } from '../common/types.ts'
import type { PictureElement } from './Pictures.ts'

/** The original's view on its screen, and where it holds the officer. */
export interface OriginalView {
  x: number
  y: number
  width: number
  height: number
  focusX: number
  focusY: number
}

/** The window as the engine has fitted the block into it: its size in game pixels and the block's place in it. */
export interface WindowFit {
  scale: number
  width: number
  height: number
  x: number
  y: number
}

/** The panel's two halves, each a whole 320 x 200 picture with the other half clear. */
export interface PanelHalves {
  left: HTMLCanvasElement
  right: HTMLCanvasElement
}

export class Layout {
  declare original: OriginalView
  declare maxScale: number
  declare scale: number
  declare width: number
  declare height: number
  declare x: number
  declare y: number
  declare panelY: number
  declare leftX: number
  declare rightX: number
  declare focusX: number
  declare focusY: number

  /**
   * @param view The original's view: { x, y, width, height, focusX, focusY } (common/Geometry.ts)
   * @param maxScale Screen pixels to a game pixel at most
   */
  constructor (view: OriginalView, maxScale = 3) {
    this.original = view
    this.maxScale = maxScale
    this.fit({ scale: maxScale, width: 320, height: 200, x: 0, y: 0 })
  }

  // The panel: the rows of the original's screen from the bottom of its view down; its halves meet at SEAM
  static get PANEL_TOP (): number { return 135 }
  static get SEAM (): number { return 166 }

  /**
   * The window as the engine has fitted the block into it ({ scale, width, height, x, y }: its size in game pixels
   * and the block's place in it, Tenkai's GameEngine.fitBlock): the panel's and the view's places follow.
   */
  fit ({ scale, width, height, x, y }: WindowFit): void {
    this.scale = scale
    this.width = width
    this.height = height
    this.x = x
    this.y = y
    // The panel moved down from the block's bottom to the window's, its left half to the window's left edge and its
    // right half to the right edge
    this.panelY = Math.floor(this.height - 200 - this.y)
    this.leftX = -this.x
    this.rightX = Math.floor(this.width - this.x - 320)
    // What the panel leaves of the window above it
    const open = this.height - (200 - Layout.PANEL_TOP)
    const v = this.original
    // The officer where the original's view puts him, relative to its middle, in the middle of the open window
    this.focusX = Math.round(this.width / 2 + v.focusX - v.width / 2)
    this.focusY = Math.round(open / 2 + v.focusY - v.height / 2)
  }

  /** The view's rectangle in block coordinates: the whole window. */
  get view (): { x: number, y: number, width: number, height: number } {
    return { x: -this.x, y: -this.y, width: this.width, height: this.height }
  }

  /**
   * A camera the original keeps for its own view (outside, View Droid), for the window's view: moved so that what
   * was at the original's focus is at the window's.
   */
  camera (c: MapPoint): MapPoint {
    return { x: c.x - (this.focusX - this.original.focusX), y: c.y - (this.focusY - this.original.focusY) }
  }

  /** A click in block coordinates as the panel's own (the original's), or null when it is not on the panel. */
  onPanel (x: number, y: number): MapPoint | null {
    const py = y - this.panelY
    if (py < Layout.PANEL_TOP - 8) return null
    if (Layout.onLeft(x - this.leftX, py)) return { x: x - this.leftX, y: py }
    if (!Layout.onLeft(x - this.rightX, py)) return { x: x - this.rightX, y: py }
    return null
  }

  /**
   * The panel's halves from the original's HUD, { left, right }, each a whole 320 x 200 picture with the other half
   * clear: the rows from the view's bottom down, the right-hand arm of gauges and the top of the first droid slot;
   * the frame round the view gone, the scanner's pipes (four blues, taken out only where the pipes run: the
   * scanner's frame and the slots have the same blues) and the green lines behind (their dark green kept only in
   * the scanner's screen, which uses it); the loose cable under the gauges' arm and the pipes' sockets on the
   * scanner gone, and the gauges' left rail drawn in where a pipe plugged into it; the black backing clear, the
   * view seen through it (the black that joins the panel's edges: outlines and the black inside the parts stay);
   * any small island of pixels left over (fewer than 30) gone; and in each half the hollows inside the parts black.
   */
  static panel (hud: PictureElement, document: Document): PanelHalves {
    const whole = Layout.cut(hud, document)
    const c = whole.getContext('2d')!
    const image = c.getImageData(0, 0, 320, 200)
    const d = image.data
    // The gauges' left rail where a pipe plugged into it (rows 172-178, x 214-216), as row 171
    for (let y = 172; y <= 178; y++) d.copyWithin((y * 320 + 214) * 4, (171 * 320 + 214) * 4, (171 * 320 + 217) * 4)
    const pipe = new Set(['34,102,136', '0,34,68', '0,68,102', '68,136,170'])
    const piped = (x: number, y: number) => (x >= 166 && x < 220 && y >= Layout.PANEL_TOP && y < 153) ||
      (x < 174 && ((x >= 153 && y >= 186) || (x >= 140 && y >= 191) || (x >= 144 && y >= 188)))
    const scanner = (x: number, y: number) => x >= 176 && x < 208 && y >= 160 && y < 191
    // The cable from the arm's lower edge, and the stubs where the pipes met the scanner and the gauges
    const loose = (x: number, y: number) => (y >= 169 && x >= 299) || (y >= 183 && x >= 288) || (y >= 183 && x >= 262 && x < 270) ||
      (x >= 174 && x < 214 && y < 155) || (x >= 170 && x < 214 && y >= 195) || (x >= 211 && x < 213 && y >= 170 && y < 181)
    // The cable's first pixels, beside the arm's own
    const cableStart = (x: number, y: number) => x >= 262 && x <= 264 && y >= 180 && y <= 182
    for (let y = 0; y < 200; y++) {
      for (let x = 0; x < 320; x++) {
        const i = (y * 320 + x) * 4
        const colour = d[i] + ',' + d[i + 1] + ',' + d[i + 2]
        if (((piped(x, y) || cableStart(x, y)) && pipe.has(colour)) || (colour === '34,68,34' && !scanner(x, y))) d.set([0, 0, 0], i)
        if (y >= Layout.PANEL_TOP && loose(x, y)) d[i + 3] = 0
      }
    }
    Layout.clearBacking(d)
    Layout.clearIslands(d, 30)
    // The scanner's box solid: black between its rails, whose ends are open; on each row only between the frame's
    // outermost pixels there, so its angled corners stay clear
    for (let y = 156; y < 195; y++) {
      let first = -1
      let last = -1
      for (let x = 167; x < 211; x++) {
        if (d[(y * 320 + x) * 4 + 3] === 0 || Layout.onLeft(x, y)) continue
        if (first < 0) first = x
        last = x
      }
      if (first < 0) continue
      for (let x = first; x <= last; x++) {
        const i = (y * 320 + x) * 4
        if (d[i + 3] === 0) d.set([0, 0, 0, 255], i)
      }
    }
    c.putImageData(image, 0, 0)
    const half = (left: boolean) => {
      const canvas = document.createElement('canvas')
      canvas.width = 320
      canvas.height = 200
      const h = canvas.getContext('2d')!
      h.drawImage(whole, 0, 0)
      const out = h.getImageData(0, 0, 320, 200)
      for (let y = 0; y < 200; y++) {
        for (let x = 0; x < 320; x++) if (Layout.onLeft(x, y) !== left) out.data[(y * 320 + x) * 4 + 3] = 0
      }
      Layout.fillHollows(out.data, 1)
      h.putImageData(out, 0, 0)
      return canvas
    }
    return { left: half(true), right: half(false) }
  }

  // The black backing made clear: every black pixel joined (side by side) to the picture's edge (but its top) or to
  // a clear one (Tenkai's PixelRegions)
  static clearBacking (d: Uint8ClampedArray): void {
    const black = (i: number) => d[i * 4 + 3] > 0 && d[i * 4] === 0 && d[i * 4 + 1] === 0 && d[i * 4 + 2] === 0
    const clear = (i: number) => i >= 0 && i < 320 * 200 && d[i * 4 + 3] === 0
    const start = (i: number) => {
      const x = i % 320
      const y = (i - x) / 320
      return x === 0 || x === 319 || y === 199 || clear(i - 1) || clear(i + 1) || clear(i - 320) || (y < 199 && clear(i + 320))
    }
    const reached = new PixelRegions(320, 200).flood(start, black)
    for (let i = 0; i < reached.length; i++) if (reached[i]) d[i * 4 + 3] = 0
  }

  // Every island of pixels (joined side by side or corner to corner) smaller than `min` made clear
  static clearIslands (d: Uint8ClampedArray, min: number): void {
    for (const island of new PixelRegions(320, 200).islands((i) => d[i * 4 + 3] > 0)) {
      if (island.length < min) for (const i of island) d[i * 4 + 3] = 0
    }
  }

  // The hollows inside the parts made black: clear pixels the outside cannot reach once the parts are grown by `r`
  // (a gap of up to 2r pixels closed), less those within `r` of the outside (so the parts keep their edges)
  static fillHollows (d: Uint8ClampedArray, r: number): void {
    const hollow = new PixelRegions(320, 200).hollows((i) => d[i * 4 + 3] > 0, r)
    for (let i = 0; i < hollow.length; i++) if (hollow[i]) d.set([0, 0, 0, 255], i * 4)
  }

  // Which half a pixel of the panel belongs to: left of the seam, and the ticker's grey angle, which reaches past
  // it (to x 172 above the scanner's frame, its lower edge stepping back left)
  static onLeft (x: number, y: number): boolean {
    return x < Layout.SEAM || (y < 162 && x <= (y <= 156 ? 172 : 171 - Math.max(0, y - 158)))
  }

  // The HUD without the part round the view
  static cut (hud: PictureElement, document: Document): HTMLCanvasElement {
    const canvas = document.createElement('canvas')
    canvas.width = hud.width
    canvas.height = hud.height
    const c = canvas.getContext('2d')!
    c.drawImage(hud, 0, 0)
    const image = c.getImageData(0, 0, canvas.width, canvas.height)
    const d = image.data
    for (let y = 0; y < Layout.PANEL_TOP; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4
        const black = d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 0
        const arm = x >= 286 && y >= 98
        const slot = x < 32 && y >= 128
        if (!((arm || slot) && !black)) d[i + 3] = 0
      }
    }
    c.putImageData(image, 0, 0)
    return canvas
  }
}
