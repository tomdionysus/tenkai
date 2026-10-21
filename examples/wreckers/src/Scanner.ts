// The battlepod long range scanner (the original's mode 3, notes/menu.md): a chart of one sector of space, the
// one battlepod n watches, with the spores in flight towards the station from that side. Run with the original's
// own state: the battlepod (0-3, kept between openings), the cross lines' y and x, the target x and the beep's
// latch (all kept between openings too).
//
// Each tick (the station keeps running underneath) the view is drawn again into a picture of palette numbers, in
// the original's order: radar_ba (the view cleared, the chart's 128 by 64 blue field, the spores, the grid and the
// cross lines from the scanner's line list), then the overlay (radtxt: the range labels 0000-4000 each side in
// red, "BATTLEPOD n"; the quit icon).
//
// The chart: a spore at (x 0-255 across the sector, y 0-127 on its way in) is a dot at (96 + x / 2, 39 + y / 2),
// white, with its last four positions behind it (worked back through its direction's step in the direction table) in colours 2, 5,
// 6, 6 (the newest first; a position above the chart's top is left out). So the station is at the bottom (range
// 0000) and the spores come down the chart towards it. The cross lines (red) follow the spore nearest the station
// (the greatest y; the first of equals; one at y 0 is never chosen): each tick both lines move up to 4 pixels
// towards it; with no spore the horizontal one goes back to the top and the vertical one settles on the middle.
// When the vertical line has arrived (it was on the target before its fourth step this tick) the scanner beeps
// once (effect $1E on channel 0), again only after it has moved off. No random numbers are drawn.

import { Hotspots } from '../../../index.ts'
import { VIEW, ViewPicture } from './ViewPicture.ts'
import { Screens } from './Screens.ts'
import { ScreenText } from '../common/ScreenText.ts'
import type { MessagesData, ScannerData, ScreenHotspot, ScreenResult } from '../common/types.ts'
import type { TextContext } from '../common/ScreenText.ts'
import type { ViewLine, ViewPictureImages } from './ViewPicture.ts'

/** The player's screen mode as the scanner reads it: whether the scanner shows. */
export interface ScannerMode {
  scanner: boolean
}

/** A spore in flight (aliens.spores): its side, its direction, where it is, and whether it is held. */
export interface ScannerSpore {
  side: number
  direction: number
  x: number
  y: number
  held?: unknown
}

// Sounds: a hotspot clicked ($29 on channel 1), the hum ($16 on channel 2)
const CLICK = 0x29
const HUM = 0x16
// The chart's top left and the glyphs of the labels: space, the digit, 0 0 0
const CHART = { x: 96, y: 39 }
const SPACE = 0x24

export class Scanner {
  declare mode: ScannerMode
  declare data: ScannerData
  declare words: string[]
  declare picture: ViewPicture
  declare pod: number
  declare crossY: number
  declare crossX: number
  declare target: number
  declare latch: boolean
  declare hit: ScreenHotspot | null
  declare spots?: Hotspots

  /** Mode 3 is showing (the player's screen mode, on the station). */
  get showing (): boolean { return this.mode.scanner }
  set showing (v: boolean) { this.mode.scanner = v }

  /**
   * @param images { icons (screens-icons.png), small, large (font-small.png, font-large.png) }
   * @param data data/scanner.json
   * @param messages data/messages.json (words: the battlepods' names are words 2, 11, 23, 32)
   * @param mode The player's screen mode (ScreenMode): `scanner` is whether the scanner shows
   */
  constructor (images: ViewPictureImages, data: ScannerData, messages: MessagesData, mode: ScannerMode = { scanner: false }) {
    this.mode = mode
    this.data = data
    this.words = messages.words
    this.picture = new ViewPicture(images, data.palette)
    this.pod = 0
    this.crossY = data.cross.y
    this.crossX = data.cross.x
    this.target = 0
    this.latch = false
  }

  /**
   * The scanner panel (hotspot 10, or B): the sound silenced (curtune $FF, every channel $2F), the next
   * battlepod if the scanner already shows, mode 3, the map's hotspot state, the hotspot list's size $E
   * (hotspots 0-14). The station keeps running.
   * @returns `{ sounds: [{ stop: true }] }`
   */
  open (): ScreenResult {
    if (this.showing) this.pod = (this.pod + 1) & 3
    this.showing = true
    return { sounds: [{ stop: true }] }
  }

  // Back to play: silence, the hum on channel 2, mode $FF
  leave (result: ScreenResult): void {
    result.sounds.push({ stop: true }, { id: HUM, channel: 2 })
    this.showing = false
    result.quit = true
  }

  /**
   * A press of a mouse button at (x, y): the quit icon (13) back to play, the scanner panel (10) the next
   * battlepod. The other HUD hotspots are the game's.
   * @returns null when neither answered, otherwise { sounds, quit? }
   */
  click (x: number, y: number): ScreenResult | null {
    if (!this.showing) return null
    this.hit = null
    this.hotspots().click(x, y)
    // (set by the hotspot clicked, which the type of `this.hit` cannot follow)
    const h = this.hit as ScreenHotspot | null
    if (!h) return null
    const result: ScreenResult = { sounds: [{ id: CLICK, channel: 1 }] }
    if (h.n === 13) this.leave(result)
    else result.sounds.push(...this.open().sounds)
    return result
  }

  /** The scanner's hotspots (Tenkai's Hotspots, by box, made once): the quit icon and the scanner panel. */
  hotspots (): Hotspots {
    if (this.spots) return this.spots
    const spots = this.spots = new Hotspots()
    for (const h of this.data.hotspots) {
      spots.add({ box: Screens.box(h), onClick: () => { this.hit = h } })
    }
    return spots
  }

  /**
   * A key: Q or Space back to play, B the next battlepod. `code` is a letter or a KeyboardEvent.code.
   * @returns as click, or null when the key does nothing here
   */
  key (code: string): ScreenResult | null {
    if (!this.showing) return null
    const k = String(code).replace(/^Key/, '').toUpperCase()
    if (k === 'B') return this.open()
    if (k !== 'Q' && k !== 'SPACE' && k !== ' ') return null
    const result: ScreenResult = { sounds: [] }
    this.leave(result)
    return result
  }

  /**
   * One tick while the scanner shows, after the station's own (the spores have moved: the waves run before the camera).
   * @param state { spores: the spores in flight (aliens.spores, [{ side, direction, x, y, held }], in
   *   the table's order) }
   * @returns `{ sounds }` (the beep when the cross lines arrive)
   */
  tick (state: { spores?: ScannerSpore[] | null }): ScreenResult | null {
    if (!this.showing) return null
    const result: ScreenResult = { sounds: [] }
    const p = this.picture
    const d = this.data
    // The view cleared, then the chart's field: 64 lines of 8 groups, plane 2 only
    p.clear()
    p.fill(d.grid.x, d.grid.y, d.grid.width, d.grid.height, d.grid.colour)
    this.spores(state.spores || [], result)
    // The line list: the grid, then the cross lines at their y and x
    const lines: ViewLine[] = d.lines.slice(0, 10)
    const [h, v] = d.lines.slice(10)
    lines.push({ ...h, y: VIEW.y + this.crossY }, { ...v, x: VIEW.x + this.crossX })
    for (const l of lines) p.line(l)
    this.texts()
    p.icon(d.icon.icon, d.icon.x, d.icon.y)
    return result
  }

  // rad_plas: the battlepod's spores with their trails, the nearest one taken as the target, the cross lines
  // stepped towards it, the beep
  spores (list: ScannerSpore[], result: ScreenResult): void {
    const p = this.picture
    const d = this.data
    let far = 0
    for (const s of list) {
      if (s.held || s.side !== this.pod) continue
      const x = s.x & 0xff
      const y = s.y & 0xff
      if (y > far) {
        this.target = x
        far = y
      }
      // The position, then four steps back through the direction table (byte arithmetic)
      const [dx, dy] = d.directions[s.direction & 7]
      const points: [number, number][] = [[x, y]]
      for (let k = 0; k < 4; k++) {
        const [px, py] = points[0]
        points.unshift([(px - dx) & 0xff, (py - dy) & 0xff])
      }
      points.forEach(([px, py], k) => {
        // A dot at (x / 2, y / 2) from the chart's corner; the old positions only while y is below 128
        if (k < 4 && py & 0x80) return
        p.set(CHART.x + (px >> 1), CHART.y + (py >> 1), d.trail[k])
      })
    }
    const y = (far >> 1) + 0x20
    this.target = ((this.target & 0xffff) >> 1) + 0x40
    let moving = false
    for (let k = 0; k < 4; k++) {
      if (this.crossY !== y) this.crossY += this.crossY < y ? 1 : -1
      moving = this.crossX !== this.target
      if (moving) this.crossX += this.crossX < this.target ? 1 : -1
    }
    if (moving) this.latch = false
    else if (!this.latch) {
      result.sounds.push({ id: d.beep.id, channel: d.beep.channel })
      this.latch = true
    }
  }

  // radtxt: the range labels (small font, "   n000" on the left, " n000" on the right), planes 0 and 1
  // cleared over both columns (so they show in colour 12), then the battlepod's name (large font, colour 14)
  texts (): void {
    const p = this.picture
    const d = this.data
    for (const l of d.labels) {
      const glyphs = l.right ? [SPACE, l.digit, 0, 0, 0, 0xff] : [SPACE, SPACE, SPACE, l.digit, 0, 0, 0, 0xff]
      p.drawSmall(glyphs, 0x7f, parseInt(l.offset.slice(1), 16))
    }
    const c = d.labelClear
    for (const [x0, width] of c.columns) {
      for (let y = c.y; y < c.y + c.height; y++) for (let x = x0; x < x0 + width; x++) p.set(x, y, p.get(x, y) & 12)
    }
    const context: TextContext = { word: (n) => this.words[n], text: () => '', slot: 0, zone: 0, destination: 0, cls: 0, cursor: false }
    const { glyphs } = ScreenText.expand(this.words[d.podWords[this.pod]], context)
    p.drawLarge(glyphs, 0x7f, parseInt(d.name.offset.slice(1), 16), d.name.colour)
  }

  /** Every frame: the view's picture, in the 320 by 200 screen. */
  draw (context: CanvasRenderingContext2D): void {
    if (!this.showing) return
    this.picture.draw(context)
  }
}
