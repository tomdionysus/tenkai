// The game control menu (the original's mode 6, notes/menu.md), drawn as the original draws it and run with the
// original's own state: the menu's text list (title, the four row labels and their colours, the message panel,
// CONFIRM), its icon list (the buttons' looks, the N and Y buttons), the hotspot group ($10 the buttons, $20 the
// confirmation), the confirmation flag, the chosen routine and the error.
//
// The game is frozen while the menu shows (the main loop's short path): only this screen, the clicks, the keys
// and the droid slots run. Each pass draws the view again into a picture of palette numbers, in the original's
// order: the background (the view cleared, the icons, the frame, the desk and its monitor), then the overlay (an
// error's text into the panel, the texts).
//
// The buttons: only NEW (text 119, Y/N, then the game's NEW: the game over and a new one -> { newGame }) and the
// quit icon. The original's RS, RL, S, L, F, ?, HS and HL, and their rows' labels (RAM, DISK, HISCORE), are gone:
// the remake has no saving, no disk and no high score table.
//
// The game reports a failure back with report(code): the panel shows text $7C + code (DISK_READ 129, ...) until
// the next button.

import { Hotspots } from '../../../index.ts'
import { ScreenText } from '../common/ScreenText.ts'
import { ViewPicture } from './ViewPicture.ts'
import { Screens } from './Screens.ts'
import type { IndexedSurface } from '../../../index.ts'
import type { MenuData, MessagesData, PlacedText, ScreenHotspot, ScreenResult, TerminalsData } from '../common/types.ts'
import type { TextContext } from '../common/ScreenText.ts'
import type { ViewPictureImages } from './ViewPicture.ts'

/** The menu's pictures: the view's, and the sheet with the desk and the monitor (terminals.png). */
export interface GameMenuImages extends ViewPictureImages {
  sheet: HTMLImageElement | HTMLCanvasElement
}

/** The player's screen mode as the menu reads it: whether the menu shows. */
export interface MenuMode {
  menu: boolean
}

// Sounds: a hotspot clicked ($29 on channel 1), the hum ($16 on channel 2)
const CLICK = 0x29

const HUM = 0x16

// The error codes and the texts they show ($7C + code)
export const ERRORS: Record<string, number> = { DISK_TYPE: 1, DISK_FULL: 2, NOT_FOUND: 3, DISK_WRITE: 4, DISK_READ: 5, FORMAT_ABORTED: 11 }

// The button parameter of NEW (hotspot 19; its place in the menu's table of routines): the only button left
const NEW = 0

// Text list entries: 0 the title, 1-4 RESTART, RAM, DISK, HISCORE, 5 the panel, 6 CONFIRM; RAM, DISK and HISCORE
// (the rows of the buttons that are gone) are not drawn
const PANEL = 5
const GONE_ROWS = [2, 3, 4]

// Icon list entries: 0 quit, 1 '?', 2-9 NEW RS RL S L F HS HL, 10 N, 11 Y; all but quit, NEW, N and Y are gone
const ICON_NEW = 2
const GONE_ICONS = [1, 3, 4, 5, 6, 7, 8, 9]

export class GameMenu {
  declare mode: MenuMode
  declare data: MenuData
  declare sheetData: TerminalsData['sheet']
  declare texts: string[]
  declare words: string[]
  declare picture: ViewPicture
  declare desk: IndexedSurface
  declare counter: number
  declare error: number
  declare confirm: boolean
  declare group: number
  declare count: number
  declare entries: PlacedText[]
  declare panelOwn: string | null
  declare looks: (number | null)[]
  declare routine: number | null
  declare hit: ScreenHotspot | null
  declare spots?: Hotspots

  /**
   * @param images { icons (screens-icons.png), small, large (font-small.png, font-large.png),
   *   sheet (terminals.png: the desk and
   *   the monitor) }
   * @param data data/menu.json
   * @param sheet data/terminals.json `sheet` (where the desk and the monitor frames are in terminals.png)
   * @param messages data/messages.json (text: the screens' text table, words: the word table)
   * @param mode The player's screen mode (ScreenMode): `menu` is whether the menu shows
   */
  constructor (images: GameMenuImages, data: MenuData, sheet: TerminalsData['sheet'], messages: MessagesData, mode: MenuMode = { menu: false }) {
    this.mode = mode
    this.data = data
    this.sheetData = sheet
    this.texts = messages.text
    this.words = messages.words
    this.picture = new ViewPicture(images, data.palette)
    this.desk = this.picture.indexed(images.sheet)
    // The monitor's counter, up 1 each pass that draws the desk (shared in the original with the data
    // terminal, the factory and the bulb desks: the game may set it)
    this.counter = 0
    this.error = 0
    this.reset()
  }

  /** Mode 6 is showing (the player's screen mode, on the station). */
  get showing (): boolean { return this.mode.menu }
  set showing (v: boolean) { this.mode.menu = v }

  // ---- what the original does on clicks and keys ----

  /**
   * Opening (the lifeforce panel, hotspot 11, or G): tune 0 unless it is the current one (the game's part), mode 6,
   * the hotspot list's size $1D (hotspots 0-29), no error, the menu reset. The game freezes until quit.
   * @returns `{ tune: 0, sounds: [] }`
   */
  open (): ScreenResult {
    this.showing = true
    this.error = 0
    this.reset()
    return { tune: 0, sounds: [] }
  }

  // Reset (N too): no name entry, no confirmation, no directory, the buttons' group, the labels in
  // colour 13, the panel's "SELECT OPTIONS", the buttons' own looks, N and Y gone
  reset (): void {
    this.confirm = false
    this.group = 0x10
    this.count = 5
    this.entries = this.data.texts.map((t) => ({ ...t }))
    for (let i = 1; i <= 4; i++) this.entries[i].colour = this.data.labelColour
    this.entries[PANEL].text = this.data.panelText
    this.panelOwn = null
    this.looks = this.data.icons.map((e) => e.icon)
    for (const i of GONE_ICONS) this.looks[i] = null
    this.looks[10] = null
    this.looks[11] = null
    this.routine = null
  }

  // NEW: RESTART highlighted (colour 14), the button pressed (image $1A), its text (119) in the panel, then the
  // confirmation
  press (n: number | undefined, result: ScreenResult): void {
    if (n !== NEW) return
    this.error = 0
    this.reset()
    this.routine = n
    this.entries[1].colour = this.data.highlight
    this.looks[ICON_NEW] = this.data.pressed
    this.entries[PANEL].text = 0x77
    // The confirmation: CONFIRM where HISCORE was, N and Y on, keys Y and N
    this.count = 6
    this.looks[10] = this.data.icons[10].icon
    this.looks[11] = this.data.icons[11].icon
    this.confirm = true
    this.group = 0x20
  }

  // Y confirms: reset, then the chosen routine (the game's callback)
  yes (result: ScreenResult): void {
    const n = this.routine
    this.reset()
    if (n === NEW) result.newGame = true
  }

  // N declines: reset, nothing done
  no (): void {
    this.reset()
  }

  // Back to play: silence, the hum on channel 2, mode $FF
  leave (result: ScreenResult): void {
    result.sounds.push({ stop: true }, { id: HUM, channel: 2 })
    this.showing = false
    result.quit = true
  }

  /**
   * A press of a mouse button at (x, y) in the 320 by 200 screen (tested on the menu's hotspots: the quit icon
   * 13, the buttons 19-27 while the group is $10, N 28 and Y 29 while it is $20; the first holding the pointer).
   * The game tries the HUD's own first (the slots, the scanner, the lifeforce panel, the message line, 0-12): in
   * the original they answer in the menu too and leave it for their screens.
   * @returns null when no hotspot answered, otherwise { sounds, and as they apply: quit, newGame }.
   *   `sounds` in order: { id, channel }
   *   effects, { stop: true } the sound player's silence.
   */
  click (x: number, y: number): ScreenResult | null {
    if (!this.showing) return null
    this.hit = null
    this.hotspots().click(x, y)
    // (set by the hotspot clicked, which the type of `this.hit` cannot follow)
    const h = this.hit as ScreenHotspot | null
    if (!h) return null
    const result: ScreenResult = { sounds: [{ id: CLICK, channel: 1 }] }
    switch (h.n) {
      case 13: this.leave(result); break
      case 28: this.no(); break
      case 29: this.yes(result); break
      default: this.press(h.parameter, result)
    }
    return result
  }

  /**
   * The menu's hotspots (Tenkai's Hotspots, by box, made once): each enabled while its group is in the menu's
   * group (the quit icon in every group); the buttons that are gone (hotspots 20-27) answer nothing, so they are
   * not in the list.
   */
  hotspots (): Hotspots {
    if (this.spots) return this.spots
    const spots = this.spots = new Hotspots()
    for (const h of this.data.hotspots) {
      if (h.n >= 20 && h.n <= 27) continue
      const group = h.n === 13 ? 0xff : Number(h.group)
      spots.add({ box: Screens.box(h), enabled: () => !!(group & this.group), onClick: () => { this.hit = h } })
    }
    return spots
  }

  /**
   * A key (the main loop's key table): Q or Space back to play, G the menu afresh, Y and N while a confirmation
   * waits. `code` is a letter ('q', 'Y') or a
   * KeyboardEvent.code ('KeyQ', 'Space'). The others (F1-F10, B, M, P) are the game's.
   * @returns as click, or null when the key does nothing here
   */
  key (code: string): ScreenResult | null {
    if (!this.showing) return null
    const k = String(code).replace(/^Key/, '').toUpperCase()
    const result: ScreenResult = { sounds: [] }
    switch (k) {
      case 'Q': case 'SPACE': case ' ': this.leave(result); break
      case 'G': return this.open()
      case 'Y': if (!this.confirm) return null; this.yes(result); break
      case 'N': if (!this.confirm) return null; this.no(); break
      default: return null
    }
    return result
  }

  /** What the game reports back after a callback: an error code (ERRORS) to show in the panel, or 0 for none. */
  report (code: number | null | undefined): void {
    this.error = code || 0
  }

  // ---- each pass ----

  /** One pass of the main loop's short path while the menu shows: the view drawn again. */
  tick (): ScreenResult | null {
    if (!this.showing) return null
    const p = this.picture
    const d = this.data
    // The background: the characters' sprites killed (nothing here), the view cleared, the icons
    p.clear()
    this.looks.forEach((n, i) => {
      const at = d.icons[i]
      if (n !== null) p.icon(n, at.x, at.y)
    })
    // Planes 2 and 3 of the 16 pixels at (256, 67) set to the mark's bits (the first four), then the frame
    for (let k = 0; k < 16; k++) p.set(d.mark.x + k, d.mark.y, (p.get(d.mark.x + k, d.mark.y) & 3) | (k < d.mark.width ? d.mark.planes : 0))
    for (const l of d.lines) p.line(l)
    // The desk (four 32 by 32 pieces, colour 0 transparent), then the monitor's 9 rows from row
    // (counter + 1) & 31
    this.counter = (this.counter + 1) & 0xffff
    const s = this.sheetData
    p.masked(this.desk, s.desk.x, s.desk.y, s.desk.width, s.desk.height, d.desk.x, d.desk.y)
    const m = s.monitor[this.counter & 31]
    p.masked(this.desk, m.x, m.y, m.width, m.height, d.monitor.x, d.monitor.y)
    // The overlay: an error's text into the panel, then the text list
    if (this.error) this.entries[PANEL].text = d.errorBase + this.error
    const context: TextContext = { word: (n) => this.words[n], text: (n) => this.texts[n], slot: 0, zone: 0, destination: 0, cls: 0, cursor: false }
    this.entries.slice(0, this.count + 1).forEach((e, i) => {
      if (GONE_ROWS.includes(i)) return
      const own = i === PANEL && this.panelOwn !== null && !this.error ? this.panelOwn : this.texts[e.text]
      const { glyphs } = ScreenText.expand(own, context)
      p.drawLarge(glyphs, 0x77f, parseInt(e.offset.slice(1), 16), e.colour & 15)
    })
    return { sounds: [] }
  }

  /** Every frame: the view's picture, in the 320 by 200 screen. */
  draw (context: CanvasRenderingContext2D): void {
    if (!this.showing) return
    this.picture.draw(context)
  }
}
