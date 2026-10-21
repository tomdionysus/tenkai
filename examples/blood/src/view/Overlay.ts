// The HUD's drawing, gathered for the 3D view to draw in WebGL over the world (BuildView's drawHud): tiles placed
// as Build's rotatesprite places them, in Blood's 320x200 screen mapped onto the window, text in Blood's fonts
// (tiles from 4096: data/tiles.json's fonts), and plain rectangles. Each tile is drawn through the palette and its
// shade, as the original drew its status bar and the weapon in hand.
import { QuadBatch } from '../../../../index.ts'
import { FLOATS, MASKED, TRANSLUCENT, TRANSLUCENT_MORE } from './geometry.ts'
import type { FontEntry, TileEntry, TilesIndex } from '../../common/types.ts'

/** Where the 320x200 screen is in the window: its top left and its scales across and down */
export interface OverlayFrame {
  x: number
  y: number
  sx: number
  sy: number
}

/** A plain rectangle in the window's pixels, its colour (r, g, b, a), under the tiles or `over` them */
export interface HudRect {
  x: number
  y: number
  w: number
  h: number
  color: number[]
  over: boolean
}

/** A frame's HUD: its vertices (FLOATS each, in the window's pixels), how many, and its rectangles */
export interface HudDrawing {
  vertices: Float32Array
  count: number
  rects: HudRect[]
}

/** How a tile is drawn on the HUD (see Overlay's draw) */
export interface DrawOptions {
  topLeft?: boolean
  scale?: number
  flipX?: boolean
  flipY?: boolean
  alpha?: number
  shade?: number
  pal?: number
  width?: number
}

/** How a text is drawn on the HUD */
export interface TextOptions {
  align?: 'center' | 'right'
  scale?: number
  shade?: number
  pal?: number
}

export default class Overlay {
  declare tiles: Record<number, TileEntry>
  declare fonts: FontEntry[]
  declare batch: QuadBatch
  declare rects: HudRect[]
  declare frame: OverlayFrame

  /** @param index data/tiles.json */
  constructor (index: TilesIndex) {
    this.tiles = index.tiles
    this.fonts = index.fonts || []
    // (a vertex as the view's: x, y, z, u, v, then the tile, shade, pal, flags and visibility the quad shares)
    this.batch = new QuadBatch({ floats: FLOATS, capacity: 512 })
    this.rects = []
    this.frame = { x: 0, y: 0, sx: 1, sy: 1 }
  }

  /** A new frame's HUD, drawn in a 320x200 screen placed at (x, y) with these scales */
  begin (frame: OverlayFrame): void {
    this.batch.begin()
    this.rects = []
    this.frame = frame
  }

  /** What the view draws: { vertices, count, rects } */
  get hud (): HudDrawing { return { vertices: this.batch.vertices, count: this.batch.count, rects: this.rects } }

  size (picnum: number): { w: number, h: number } { const t = this.tiles[picnum]; return t ? { w: t.w, h: t.h } : { w: 0, h: 0 } }

  /**
   * A tile at (x, y) in the 320x200 screen: its centre with its offsets (rotatesprite's way), or its top left with
   * `topLeft`; `scale`, `flipX`, `flipY`, `alpha` (0.33 or 0.66: Blood's two translucencies), `shade` (Build's,
   * darker up to 63), `pal`, `width` (only so much of it from its left: a gauge)
   */
  draw (picnum: number, x: number, y: number, o: DrawOptions = {}): void {
    const t = this.tiles[picnum]
    if (!t || t.page === undefined || !t.w) return
    const scale = o.scale || 1
    const w = Math.min(t.w, o.width === undefined ? t.w : o.width)
    if (w <= 0) return
    let dx = x, dy = y
    if (!o.topLeft) { dx -= (t.w / 2 + t.xo) * scale; dy -= (t.h / 2 + t.yo) * scale }
    const f = this.frame
    const X0 = f.x + dx * f.sx, Y0 = f.y + dy * f.sy, X1 = X0 + w * scale * f.sx, Y1 = Y0 + t.h * scale * f.sy
    const e = 0.001
    let u0 = 0, u1 = w - e, v0 = 0, v1 = t.h - e
    if (o.flipX) { u0 = t.w - e; u1 = t.w - w }
    if (o.flipY) { const k = v0; v0 = v1; v1 = k }
    let flags = MASKED
    if (o.alpha !== undefined && o.alpha < 1) flags |= o.alpha < 0.5 ? TRANSLUCENT_MORE : TRANSLUCENT
    this.quad(X0, Y0, X1, Y1, u0, v0, u1, v1, picnum, o.shade || 0, o.pal || 0, flags)
  }

  quad (X0: number, Y0: number, X1: number, Y1: number, u0: number, v0: number, u1: number, v1: number, pic: number, shade: number, pal: number, flags: number): void {
    this.batch.quad([[X0, Y0, 0, u0, v0], [X1, Y0, 0, u1, v0], [X1, Y1, 0, u1, v1], [X0, Y1, 0, u0, v1]], [pic, shade, pal, flags, 0])
  }

  /** Blood's DrawStatNumber: digits from tile `base` (0) up, each placed by its centre */
  number (text: string, base: number, x: number, y: number, o: DrawOptions = {}): void {
    const width = this.size(base).w + 1
    for (const ch of String(text)) {
      if (ch !== ' ') this.draw(base + ch.charCodeAt(0) - 48, x, y, o)
      x += width * (o.scale || 1)
    }
  }

  /** The width of a text in a font, in the 320x200 screen's pixels */
  textWidth (text: string, font = 0): number {
    const f = this.fonts[font]
    if (!f) return 0
    let w = 0
    for (const ch of String(text)) { const g = f.glyphs[ch.charCodeAt(0)]; if (g) w += g[0] + f.spacing }
    return w
  }

  /** Text in one of Blood's fonts, its top left at (x, y) (`align`: 'center' or 'right' about x), in `pal` and `shade` */
  text (text: string, x: number, y: number, font = 0, o: TextOptions = {}): void {
    const f = this.fonts[font]
    if (!f) return
    const scale = o.scale || 1
    if (o.align === 'center') x -= this.textWidth(text, font) * scale / 2
    else if (o.align === 'right') x -= this.textWidth(text, font) * scale
    for (const ch of String(text)) {
      const code = ch.charCodeAt(0), g = f.glyphs[code]
      if (!g) continue
      // (a glyph's top is given against the line's baseline: the line's height down from its top)
      if (code > 32) this.draw(f.tile + code - 32, x, y + (f.height + g[1]) * scale, { topLeft: true, scale, shade: o.shade, pal: o.pal })
      x += (g[0] + f.spacing) * scale
    }
  }

  /** A plain rectangle in the window's pixels, under the tiles or `over` them */
  rect (x: number, y: number, w: number, h: number, color: number[], over = false): void { this.rects.push({ x, y, w, h, color, over }) }
}
