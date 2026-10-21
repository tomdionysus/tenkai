// The Mentat's help the top bar's MENTAT opens in a battle, as the Amiga original shows it (the list captured in the
// emulator; what a subject shows from OpenDUNE's GUI_Mentat_ShowHelpList, _Draw, _ShowHelp and _Loop, as the
// original took no clicks on its list in the emulator): the house's Mentat (MENTAT?.CPS, the face alive) with the
// frame at (128, 48), 184 x 112, filled grey, "Select Subject:" at (144, 50) in NEW8P, eleven lines of subjects in
// NEW6P from line 64 a line every 8 (headings from x 144, subjects from 152), white with their dark red shadow, the
// scroll bar at (296, 72), 8 x 72 (dark, its thumb white a pixel in), its arrows above and below it (MENTAT.ENG's
// 10 and 12, pressed 11 and 13), and Exit at (200, 168). A subject clicked once is selected, again opened: its
// picture in the frame, its details' lines appearing at its top left a line every 15 GUI ticks after 30, then the
// Mentat says its text across the top (MentatSpeech); Exit goes back to the list. The keys: arrows up and down,
// page up and down, Enter or space to open, Escape, E or N for Exit. A ModalScreen as big as the original's screen;
// it holds a one-person game, as the original does, and never a game of several.

import { Typewriter } from '../../../index.ts'
import { ModalScreen } from './ModalScreen.ts'
import { MentatFace } from './MentatFace.ts'
import { MentatSpeech } from './MentatSpeech.ts'
import { MentatScreen } from './MentatScreen.ts'
import { MentatHelpList } from './MentatHelpList.ts'
import type { GameEngine, Hotspot, IndexedFont, IndexedSheet, IndexedSurface, Page, Palette } from '../../../index.ts'
import type { MentatTopic, MentatTopics } from '../common/types.ts'
import type { MentatArt } from './CampaignArt.ts'
import type { HoldPolicy } from './HoldPolicy.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'
import type { PictureStore } from './PictureStore.ts'

/** The options of a {@link MentatHelpScreen}. */
export interface MentatHelpScreenOptions {
  engine: GameEngine
  layout: Layout
  orders: Orders
  policy: HoldPolicy
  browser: Page
  palette: Palette
  mentats: Record<string, MentatArt>
  buttons: IndexedSheet
  font: IndexedFont
  messageFont: IndexedFont
  strings: string[]
  texts: Record<string, string[]>
  topics: Record<string, MentatTopics>
  store: PictureStore
}

/** A button of the screen: where it is and its shape (the next shape pressed). */
export interface HelpButton {
  x: number
  y: number
  shape: number
}

/** A subject open: its picture, its details' lines, how many show, and the typewriter bringing them out. */
export interface OpenSubject {
  picture: IndexedSurface | null
  details: string[]
  shown: number
  typing: Typewriter
}

export class MentatHelpScreen extends ModalScreen {
  declare mentats: Record<string, MentatArt>
  declare buttons: IndexedSheet
  declare font: IndexedFont
  declare messageFont: IndexedFont
  declare strings: string[]
  declare texts: Record<string, string[]>
  declare topics: Record<string, MentatTopics>
  declare store: PictureStore
  declare browser: Page
  declare list: MentatHelpList | null
  declare subject: OpenSubject | null
  declare ticks: number
  declare clicked: boolean
  declare exitSpot: Hotspot
  declare upSpot: Hotspot
  declare downSpot: Hotspot
  /** Where on the thumb the scroll bar was taken hold of, or null */
  declare dragging: number | null
  /** The house's letter and the mission's briefing picture, once opened */
  declare letter: string
  declare briefing: string | null
  declare mentat: MentatArt
  declare face: MentatFace
  declare speech: MentatSpeech
  /** The tick the Mentat began to speak */
  declare speechFrom?: number

  /**
   * @param options
   * @param options.engine
   * @param options.layout
   * @param options.palette The game palette
   * @param options.mentats The Mentats by letter: `{ background, colours, shapes }`
   * @param options.buttons MENTAT.ENG's buttons
   * @param options.font NEW6P
   * @param options.messageFont NEW8P
   * @param options.strings DUNE.ENG
   * @param options.texts TEXT?.ENG by house letter
   * @param options.store The subjects' pictures
   * @param options.orders
   * @param options.topics MENTAT?.ENG by house letter: { topics }
   * @param options.policy Whether it holds the game (one person's)
   * @param options.browser The face's random
   */
  constructor ({ engine, layout, orders, policy, browser, palette, mentats, buttons, font, messageFont, strings, texts, topics, store }: MentatHelpScreenOptions) {
    super({ engine, layout, orders, width: 320, height: 200, palettes: { palette, regions: [] }, why: 'mentat', border: true, policy })
    this.mentats = mentats
    this.buttons = buttons
    this.font = font
    this.messageFont = messageFont
    this.strings = strings
    this.texts = texts
    this.topics = topics
    this.store = store
    this.browser = browser
    this.list = null
    this.subject = null
    this.ticks = 0
    this.clicked = false
    this.addSpots()
  }

  // DUNE.ENG
  static get SELECT_SUBJECT () { return 48 }
  // The play screen's palette
  static get FILL () { return 16 }
  static get INK () { return 17 }
  static get SHADOW () { return 31 }
  static get BAR () { return 19 }
  // The selected subject's ink (the original's selection not seen in the emulator: OpenDUNE's darker colour)
  static get SELECTED () { return 19 }
  // The layout, from the original's screen
  static get FRAME () { return MentatScreen.PICTURE }
  static get TITLE (): { x: number, y: number } { return { x: 144, y: 50 } }
  static get LINES (): { y: number, step: number, heading: number, subject: number, width: number } { return { y: 64, step: 8, heading: 144, subject: 152, width: 136 } }
  static get BAR_RECT (): { x: number, y: number, width: number, height: number } { return { x: 296, y: 72, width: 8, height: 72 } }
  static get UP (): HelpButton { return { x: 296, y: 64, shape: 10 } }
  static get DOWN (): HelpButton { return { x: 296, y: 144, shape: 12 } }
  static get EXIT (): HelpButton { return { x: 200, y: 168, shape: MentatScreen.SHAPES.exit } }
  // The details come out a line a tick after the first, which waits 30 ticks (so, a Typewriter: 15 of waiting beyond its 16)
  static get DETAILS (): { x: number, y: number, line: number, wait: number, every: number } { return { x: 133, y: 51, line: 8, wait: 15, every: 16 } }
  // The fonts draw their letters a column left of where the original puts them
  static get FONT_LEFT () { return 1 }

  /** The buttons and the list's lines, in the screen's own coordinates. */
  addSpots (): void {
    const listing = () => !this.subject
    const button = (b: HelpButton, enabled: boolean | (() => boolean), onDown: Hotspot['onDown'] | null, onClick?: Hotspot['onClick']): Hotspot => {
      // MENTAT.ENG has the buttons' shapes
      const shape = this.buttons.get(b.shape) as IndexedSurface
      return this.hotspots.add({ rect: [b.x, b.y, b.x + shape.width, b.y + shape.height], enabled, onDown: onDown === null ? undefined : onDown, onClick })
    }
    this.exitSpot = button(MentatHelpScreen.EXIT, true, null, () => this.exit())
    this.upSpot = button(MentatHelpScreen.UP, listing, () => this.list?.scroll(-1))
    this.downSpot = button(MentatHelpScreen.DOWN, listing, () => this.list?.scroll(1))
    const bar = MentatHelpScreen.BAR_RECT
    this.hotspots.add({
      rect: [bar.x, bar.y, bar.x + bar.width, bar.y + bar.height],
      enabled: listing,
      onDown: (spot, x, y) => this.barDown(y),
      onDrag: (spot, x, y) => { if (this.dragging !== null && this.list) this.list.dragTo(y - bar.y - 1 - this.dragging) }
    })
    const l = MentatHelpScreen.LINES
    for (let i = 0; i < MentatHelpList.LINES; i++) {
      this.hotspots.add({ rect: [l.heading, l.y + i * l.step, l.subject + l.width, l.y + (i + 1) * l.step], enabled: listing, onDown: () => this.pick(i) })
    }
  }

  /**
   * Opens it for the player's house in a mission.
   * @param letter The house's letter (A, H or O)
   * @param mission The mission (1-9)
   * @param briefing The mission's briefing picture
   */
  // @ts-expect-error Its own open (for a house and mission), in place of ModalScreen's open (whether it is open)
  open (letter: string, mission: number, briefing: string | null): void {
    this.letter = letter
    this.briefing = briefing
    this.list = new MentatHelpList({ topics: this.topics[letter].topics, campaign: mission - 1 })
    this.mentat = this.mentats[letter]
    this.face = new MentatFace({ mentat: letter, shapes: this.mentat.shapes, random: (a, b) => this.browser.random(a, b) })
    this.subject = null
    this.dragging = null
    this.colour(this.mentat.colours.slice())
    this.show()
  }

  close (): void {
    super.close()
  }

  /** Exit: from a subject back to the list, from the list back to the battle. */
  exit (): void {
    if (!this.subject) return this.close()
    this.subject = null
    this.colour(this.mentat.colours.slice())
  }

  /** A line pressed: selected, or opened when it was. */
  pick (line: number): void {
    if (!this.list) return
    const subject = this.list.click(line)
    if (subject) this.read(subject)
  }

  /** The scroll bar pressed: on the thumb it drags, above or below it a page. */
  barDown (y: number): void {
    if (!this.list) return
    const list = this.list
    const t = list.thumb()
    const at = y - MentatHelpScreen.BAR_RECT.y - 1
    this.dragging = null
    if (at >= t.position && at <= t.position + t.size) this.dragging = at - t.position
    else list.scroll(at < t.position ? -MentatHelpList.LINES : MentatHelpList.LINES)
  }

  /** A subject opened: its picture, its details and the Mentat's words. */
  async read (subject: MentatTopic): Promise<void> {
    if (!this.list) return
    const page = this.list.page(subject, this.texts[this.letter], this.briefing)
    const picture = page.picture ? await this.store.picture(page.picture) : null
    const colours = this.mentat.colours.slice()
    if (picture && picture.colours) for (let i = 1; i < 16; i++) colours[i] = picture.colours[i]
    this.colour(colours)
    this.subject = { picture: picture ? picture.surface : null, details: page.details || [], shown: 0, typing: new Typewriter({ every: MentatHelpScreen.DETAILS.every, wait: MentatHelpScreen.DETAILS.wait }) }
    this.speech = new MentatSpeech({ text: page.text, font: this.messageFont })
    this.ticks = 0
  }

  key (e: KeyboardEvent): boolean {
    if (!this.open) return false
    const k = e.key
    let used = true
    const list = this.list as MentatHelpList
    switch (k) {
      case 'ArrowUp': if (!this.subject) list.up(); break
      case 'ArrowDown': if (!this.subject) list.down(); break
      case 'PageUp': if (!this.subject) list.scroll(-MentatHelpList.LINES); break
      case 'PageDown': if (!this.subject) list.scroll(MentatHelpList.LINES); break
      case 'Enter':
      case ' ': {
        if (this.subject) this.clicked = true
        else if (list.chosen()) this.read(list.chosen() as MentatTopic)
        break
      }
      case 'Escape':
      case 'e':
      case 'E':
      case 'n':
      case 'N': this.exit(); break
      default: used = false
    }
    return used
  }

  /** A press anywhere while the Mentat speaks goes on: the details all at once, or the next sentence. */
  click (x: number, y: number): boolean {
    if (this.subject) this.clicked = true
    return super.click(x, y)
  }

  update (): void {
    if (!this.list) return
    this.ticks++
    const p = this.pointer
    const s = this.subject
    if (!s) {
      this.face.tick(MentatSpeech.STILL, p.x, p.y)
      return
    }
    if (s.shown < s.details.length) {
      if (this.clicked) s.typing.all(s.details.length)
      else s.typing.tick(s.details.length)
      s.shown = s.typing.typed
      this.clicked = false
      this.speechFrom = this.ticks
    } else {
      this.speech.tick(this.ticks - (this.speechFrom || 0), this.clicked)
      this.clicked = false
    }
    this.face.tick(s.shown < s.details.length || this.speech.finished ? MentatSpeech.STILL : this.speech.mode, p.x, p.y)
  }

  /** Words in a font, white with the dark red shadow (or another ink). */
  write (frame: IndexedSurface, font: IndexedFont, words: string, x: number, y: number, ink = MentatHelpScreen.INK): void {
    font.draw(frame, words, x + MentatHelpScreen.FONT_LEFT, y, { colours: { 1: ink, 31: MentatHelpScreen.SHADOW } })
  }

  /** A button's shape, pressed while held on it. */
  button (frame: IndexedSurface, b: HelpButton, spot: Hotspot, pointer: { x: number, y: number }): void {
    const down = this.hotspots.held(spot, pointer.x, pointer.y)
    // MENTAT.ENG has each button's shape and its pressed one
    frame.blit(this.buttons.get(b.shape + (down ? 1 : 0)) as IndexedSurface, { dx: b.x, dy: b.y })
  }

  paint (frame: IndexedSurface): void {
    // The pointer in the screen's own coordinates (from the moves the engine passes the Screen)
    const pointer = this.pointer
    frame.clear(0)
    if (!this.list) return
    frame.blit(this.mentat.background, { dx: 0, dy: 0 })
    if (this.subject) this.paintSubject(frame)
    else this.paintList(frame, pointer)
    this.face.drawShoulder(frame)
    this.face.draw(frame)
    if (this.subject && this.speech.showing) {
      const text = MentatScreen.TEXT
      this.speech.showing.forEach((line: string, i: number) => this.messageFont.draw(frame, line, text.x, text.y + i * text.line, { colours: { 1: 1, 31: 31 } }))
    }
    this.button(frame, MentatHelpScreen.EXIT, this.exitSpot, pointer)
  }

  paintList (frame: IndexedSurface, pointer: { x: number, y: number }): void {
    if (!this.list) return
    const f = MentatHelpScreen.FRAME
    frame.fill(f.x, f.y, f.width, f.height, MentatHelpScreen.FILL)
    const title = MentatHelpScreen.TITLE
    this.write(frame, this.messageFont, this.strings[MentatHelpScreen.SELECT_SUBJECT] || '', title.x, title.y)
    const l = MentatHelpScreen.LINES
    this.list.lines().forEach((line, i) => {
      const ink = line.selected && !line.heading ? MentatHelpScreen.SELECTED : MentatHelpScreen.INK
      this.write(frame, this.font, line.subject.title.toUpperCase(), line.heading ? l.heading : l.subject, l.y + i * l.step, ink)
    })
    const bar = MentatHelpScreen.BAR_RECT
    const t = this.list.thumb()
    frame.fill(bar.x, bar.y, bar.width, bar.height, MentatHelpScreen.BAR)
    frame.fill(bar.x + 1, bar.y + 1 + t.position, bar.width - 2, t.size, MentatHelpScreen.INK)
    this.button(frame, MentatHelpScreen.UP, this.upSpot, pointer)
    this.button(frame, MentatHelpScreen.DOWN, this.downSpot, pointer)
  }

  paintSubject (frame: IndexedSurface): void {
    const f = MentatHelpScreen.FRAME
    const s = this.subject
    if (!s) return
    if (s.picture) frame.blit(s.picture, { sx: 0, sy: 0, w: f.width, h: f.height, dx: f.x, dy: f.y })
    else frame.fill(f.x, f.y, f.width, f.height, MentatHelpScreen.FILL)
    const d = MentatHelpScreen.DETAILS
    for (let i = 0; i < s.shown; i++) this.write(frame, this.font, s.details[i].toUpperCase(), d.x, d.y + i * d.line)
  }
}
