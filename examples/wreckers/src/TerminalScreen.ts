// The data terminals (game mode 7) and the promotion letter (mode 10), as notes/terminals.md describes them.
//
// A terminal is a console rectangle of type 17 or 18 that opens on the officer's eighth push (one counter shared
// by all of them). Its screen is drawn into the view every tick from the station's state: the frame,
// the quit icon, the operator at his desk with the monitor scrolling a row a tick, the officer's name, rank and
// number, LOCATION (the zone it was opened in), STATUS (a text chosen every tick for the officer's zone through
// the table of zone statuses and nine routines, some of which patch the text) and, during the self-destruct, the time
// left. The station keeps running; Q, Space or the quit icon go straight back to play.
//
// When a promotion is waiting for the officer under control, the push shows the letter instead: the
// fanfare, a fade to black, the letter (portrait, texts, seal, badge), a fade up, 625 x (rank + 1) points, then
// it waits for fire, the left button, Space or Q, and fades back to play. The game is suspended
// meanwhile, apart from two silent ticks on the way back.

// Palette A in play, which mode 7 keeps: the colours of the lines and texts by index

import { Hotspots } from '../../../index.ts'
import type { MessagesData, TerminalsData } from '../common/types.ts'
import type { BitmapFont } from '../../../index.ts'

/** The STATUS line: the status's number (null for none) and its text. */
export interface TerminalStatusLine {
  number: number | null | undefined
  text: string
}

/** What a terminal reads each tick (src/PlayerView.ts terminalState). */
export interface TerminalState {
  officer: number
  rank: number
  /** His zone (none before he is in play). */
  zone: number | undefined
  counts?: number[]
  levels?: number[]
  bulbs?: { unstable: boolean, level: number }[]
  pods?: number[]
  building?: number
  status?: TerminalStatusLine | null
  openZone?: number | null
  countdown?: { minutes: number, seconds: number } | null
}

/** The terminal's pictures: the sheet (data/terminals.png) and the icons (data/screens-icons.png). */
export interface TerminalImages {
  sheet: CanvasImageSource
  icons: CanvasImageSource
}

const COLOUR: Record<number, string> = { 0: '#000000', 8: '#0000ee', 10: '#00aa00', 12: '#cc4422', 13: '#cc8800', 14: '#eeee00', 15: '#eeeeee' }
// The words table: zone names from 0, number words from 37 ($A5 - $80 + n is "ONE".."THREE"), the officers'
// names from 48, ranks from 51, their service numbers from 65
const NAMES = 48
const RANKS = 51
const SERVICE = 65

export class TerminalScreen {
  declare images: TerminalImages
  declare data: TerminalsData
  declare fonts: { large: BitmapFont }
  declare words: string[]
  declare texts: string[]
  declare openZone: number
  declare counter: number
  declare state: TerminalState | null
  declare status: TerminalStatusLine

  /**
   * What an opening shows: the letter when one is pending for the officer under control
   * (the pending letter's officer is the current one), else the terminal. A letter for another officer waits until he is back in control.
   */
  static opens (pending: number | null | undefined, current: number | null | undefined): 'letter' | 'terminal' {
    return pending !== null && pending !== undefined && pending === current ? 'letter' : 'terminal'
  }

  // ---- The terminal screen (mode 7)

  /**
   * @param images { sheet (data/terminals.png), icons (data/screens-icons.png) }
   * @param data data/terminals.json
   * @param fonts { large } (BitmapFont, the original's large font)
   * @param messages data/messages.json (text, words)
   */
  constructor (images: TerminalImages, data: TerminalsData, fonts: { large: BitmapFont }, messages: MessagesData) {
    this.images = images
    this.data = data
    this.fonts = fonts
    this.words = messages.words
    this.texts = messages.text
    this.openZone = 0
    // The monitor's counter, up 1 every tick the screen is drawn (never reset)
    this.counter = 0
    this.state = null
    this.status = { number: null, text: '' }
  }

  // Text n of the screens' table, its words expanded
  text (n: number): string {
    return (this.texts[n] || '').replace(/\{(\d+)\}/g, (m, w: string) => this.words[Number(w)] || '')
  }

  /**
   * Open (the rest of the opening after the letter test): the location line is the officer's zone now.
   * Returns what the game does: tune 0 (unless it is already the tune), mode 7, the HUD's hotspot group 1 with
   * slot 0 selected.
   */
  open (state: TerminalState): { tune: number } {
    // (he is in play as a terminal opens)
    this.openZone = state.zone as number
    this.update(state, false)
    return { tune: 0 }
  }

  /**
   * One logic tick in mode 7 (both the logic and the drawing step's mode 7 routines). `state`:
   *   officer    0-2 (Tweddell, Hambleton, Knight)
   *   rank       his rank, 0-7
   *   zone       his current zone (worked out from his position every tick)
   *   counts     aliens per zone, 2 each (the zone counts; the remake's aliens.counts)
   *   levels     [generator, atmosphere, gravity, factory] (the system levels; aliens.levels), 0-208
   *   bulbs      per bulb { unstable, level } (bulbs.list; level 8 is cold)
   *   pods       who sleeps in each cryo pod, $FF none (officers.pods)
   *   building   factory ports with a droid ordered and not finished (droids with `building`)
   *   countdown  null, or { minutes, seconds } left of the self-destruct
   */
  update (state: TerminalState, tick = true): void {
    this.state = state
    if (tick) this.counter = (this.counter + 1) & 0xffff
    // The STATUS line and the zone it was opened in, as the server sends them (common/TerminalStatus.ts)
    this.status = state.status || { number: null, text: '' }
    if (state.openZone !== undefined && state.openZone !== null) this.openZone = state.openZone
  }

  /** The terminal's buttons (Tenkai's Hotspots): its quit icon, which calls `quit` (the HUD's own are the game's). */
  hotspots (quit: () => void): Hotspots {
    const spots = new Hotspots()
    spots.add({ rect: this.data.terminal.icon.hotspot, onClick: quit })
    return spots
  }

  // The value of each layout entry: the header's tokens as the original patches them, the countdown's time
  // "MM.SS" (patched into its text every draw)
  value (n: number): string {
    const s = this.state
    if (!s) return this.text(n).replace(/\*/g, this.words[this.openZone] || '')
    const two = (v: number): string => String(v).padStart(2, '0')
    if (n === 59) return this.words[NAMES + s.officer]
    if (n === 60) return this.words[SERVICE + s.officer]
    if (n === 61) return this.words[RANKS + s.rank]
    if (n === 74 && s.countdown) return ' ' + two(s.countdown.minutes) + '.' + two(s.countdown.seconds)
    return this.text(n).replace(/\*/g, this.words[this.openZone] || '')
  }

  /** Draw the view as the tick left it (screen coordinates; the HUD is drawn by the game, over it). */
  draw (context: CanvasRenderingContext2D): void {
    // Nothing until its first state (the next tick, or the page's own at once)
    if (!this.state) return
    const t = this.data.terminal
    const sheet = this.images.sheet
    const v = t.view
    // The view cleared; the quit icon (16 x 16, opaque)
    context.fillStyle = COLOUR[0]
    context.fillRect(v.x, v.y, v.width, v.height)
    context.drawImage(this.images.icons, t.icon.icon * 16, 0, 16, 16, t.icon.x, t.icon.y, 16, 16)
    // The frame's lines, in list order (the last, colour 0, trims the word-wide horizontals at x 271)
    for (const l of t.lines) {
      context.fillStyle = COLOUR[l.colour]
      if (l.vertical) context.fillRect(l.x, l.y, 1, l.length)
      else context.fillRect(l.x, l.y, l.length, 1)
    }
    // The desk (masked), then the monitor's 9 rows from row (counter & 31), worked out over the desk
    const d = this.data.sheet.desk
    context.drawImage(sheet, d.x, d.y, d.width, d.height, t.desk.x, t.desk.y, d.width, d.height)
    const m = this.data.sheet.monitor[this.counter & 31]
    context.drawImage(sheet, m.x, m.y, m.width, m.height, t.monitor.x, t.monitor.y, m.width, m.height)
    // The screen's layout, 7 entries, or 9 with DESTRUCT and the time during the self-destruct
    const large = this.fonts.large
    const count = this.state.countdown ? t.countdown : t.normal
    for (const e of t.layout.slice(0, count)) large.draw(context, this.value(e.text), e.x, e.y, { colour: COLOUR[e.colour] })
    // The status, all at once
    large.draw(context, this.status.text, t.status.x, t.status.y, { colour: COLOUR[t.status.colour] })
  }
}

// ---- The promotion letter (mode 10)
