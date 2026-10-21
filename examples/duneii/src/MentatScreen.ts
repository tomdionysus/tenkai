// A Mentat speaking, as the original shows it (OpenDUNE's GUI_Mentat_Show, GUI_Mentat_Display and GUI_Mentat_Loop;
// the Amiga's screen checked against the emulator's captures, build/shots/mentat): the Mentat's picture (MENTAT?.CPS)
// with the face coming alive (MentatFace), the subject's picture in the frame at (128, 48), 184 x 112, the shoulder
// drawn over its edge, and the text a sentence at a time across the top (MentatSpeech; NEW8P in its own colours). When
// the Mentat has finished, the buttons: Proceed and Repeat after a briefing (Repeat says it all again), or, after the
// Bene Gesserit's introduction of a house, the question "Do you wish to join House ...?" (MISC.ENG) with Yes and No.
// The screen's colours are the Mentat's (0 and 16-31) and the picture's (1-15). A full-screen ModalScreen between
// battles: it holds no game.

import type { GameEngine, Hotspot, IndexedFont, IndexedSheet, IndexedSurface, Page, Palette } from '../../../index.ts'
import type { Box } from '../common/types.ts'
import { ModalScreen } from './ModalScreen.ts'
import { MentatFace } from './MentatFace.ts'
import { MentatSpeech } from './MentatSpeech.ts'
import type { MentatArt } from './CampaignArt.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'
import type { PictureStore } from './PictureStore.ts'

/** What a Mentat says, and the buttons after it. */
export interface MentatTalk {
  /** 'A', 'H', 'O' or 'M' */
  mentat: string
  /** The subject's picture (a WSA name), or null */
  picture: string | null
  text: string
  /** Two of 'yes', 'no', 'proceed', 'repeat', in their order */
  buttons: string[]
  /** The house the question asks about (the introduction), or null */
  question?: number | null
  /** Called with the button pressed */
  chosen: ((name: string) => void) | null
  /** The colours shown before, to fade from */
  from?: string[] | null
}

/** A talk being shown: with its Mentat's art and its picture. */
export type ShownTalk = MentatTalk & { mentatShapes: MentatArt, pictureSurface: IndexedSurface | null }

/** A button's hotspot, with its name. */
export interface NamedSpot extends Hotspot {
  name: string
}

/** The options of a {@link MentatScreen}. */
export interface MentatScreenOptions {
  engine: GameEngine
  layout: Layout
  orders: Orders
  browser: Page
  palette: Palette
  mentats: Record<string, MentatArt>
  buttons: IndexedSheet
  misc: IndexedSurface
  messageFont: IndexedFont
  store: PictureStore
}

export class MentatScreen extends ModalScreen {
  declare browser: Page
  declare mentats: Record<string, MentatArt>
  declare buttons: IndexedSheet
  declare misc: IndexedSurface
  declare messageFont: IndexedFont
  declare store: PictureStore
  /** What is being said, or null before anything is */
  declare talk: ShownTalk | null
  declare ticks: number
  declare clicked: boolean
  declare face: MentatFace
  declare speech: MentatSpeech
  declare spots: NamedSpot[]

  /**
   * @param options
   * @param options.engine
   * @param options.layout
   * @param options.palette The game palette
   * @param options.mentats The Mentats by letter: `{ background, colours, shapes }`
   * @param options.buttons MENTAT.ENG's buttons
   * @param options.misc MISC.ENG (the question)
   * @param options.messageFont NEW8P
   * @param options.store The subjects' pictures
   * @param options.orders
   * @param options.browser The face's random
   */
  constructor ({ engine, layout, orders, browser, palette, mentats, buttons, misc, messageFont, store }: MentatScreenOptions) {
    super({ engine, layout, orders, width: 320, height: 200, palettes: { palette, regions: [] }, holds: false, border: true })
    this.browser = browser
    this.mentats = mentats
    this.buttons = buttons
    this.misc = misc
    this.messageFont = messageFont
    this.store = store
    this.talk = null
    this.ticks = 0
    this.clicked = false
  }

  static get PICTURE (): Box { return { x: 128, y: 48, width: 184, height: 112 } }
  static get TEXT (): { x: number, y: number, line: number } { return { x: 4, y: 1, line: 11 } }
  static get BUTTONS (): { x: number, y: number }[] { return [{ x: 168, y: 168 }, { x: 240, y: 168 }] }
  // MENTAT.ENG's button shapes (each followed by its pressed one)
  static get SHAPES (): Record<string, number> { return { yes: 0, no: 2, exit: 4, proceed: 6, repeat: 8 } }
  // MISC.ENG: the question's start (208 x 24) and each house's name below it, 24 lines a house
  static get QUESTION (): { width: number, height: number, name: number } { return { width: 208, height: 24, name: 104 } }

  /**
   * Shows a Mentat speaking.
   * @param talk
   * @param talk.mentat 'A', 'H', 'O' or 'M'
   * @param talk.picture The subject's picture (a WSA name), or null
   * @param talk.text What the Mentat says
   * @param talk.buttons Two of 'yes', 'no', 'proceed', 'repeat', in their order
   * @param talk.question The house the question asks about (the introduction), or null
   * @param talk.chosen Called with the button pressed
   * @param talk.from The colours shown before, to fade from (optional)
   */
  async say (talk: MentatTalk): Promise<void> {
    const mentat = this.mentats[talk.mentat]
    const picture = talk.picture ? await this.store.picture(talk.picture) : null
    const colours = mentat.colours.slice()
    if (picture && picture.colours) for (let i = 1; i < 16; i++) colours[i] = picture.colours[i]
    this.colour(colours, talk.from || null)
    this.talk = Object.assign({ mentatShapes: mentat, pictureSurface: picture ? picture.surface : null }, talk)
    this.face = new MentatFace({ mentat: talk.mentat, shapes: mentat.shapes, random: (a, b) => this.browser.random(a, b) })
    this.speech = new MentatSpeech({ text: talk.text, font: this.messageFont })
    this.hotspots.clear()
    this.spots = MentatScreen.BUTTONS.map((b, i) => {
      const name = talk.buttons[i]
      // MENTAT.ENG has every button's shape
      const shape = this.buttons.get(MentatScreen.SHAPES[name])!
      return this.hotspots.add({ rect: [b.x, b.y, b.x + shape.width, b.y + shape.height], enabled: () => this.speech.finished, onClick: () => this.press(name), name })
    })
    this.ticks = 0
    this.show()
  }

  press (name: string): Promise<void> | undefined {
    // Pressed only on a talk shown
    const talk = this.talk!
    if (name === 'repeat') return this.say(talk)
    // The screen stays until the campaign moves on (the next screen fades from its colours)
    const chosen = talk.chosen
    talk.chosen = null
    if (chosen) chosen(name)
  }

  /** A press anywhere: the buttons when they show; while the Mentat speaks, on to the next sentence. */
  click (x: number, y: number): boolean {
    if (this.speech && !this.speech.finished) this.clicked = true
    return super.click(x, y)
  }

  update (): void {
    if (!this.talk) return
    this.ticks++
    this.speech.tick(this.ticks, this.clicked)
    this.clicked = false
    const p = this.pointer
    this.face.tick(this.speech.finished ? MentatSpeech.STILL : this.speech.mode, p.x, p.y)
  }

  paint (frame: IndexedSurface): void {
    // The pointer in the screen's own coordinates (from the moves the engine passes the Screen)
    const pointer = this.pointer
    frame.clear(0)
    const t = this.talk
    if (!t) return
    frame.blit(t.mentatShapes.background, { dx: 0, dy: 0 })
    const pic = MentatScreen.PICTURE
    if (t.pictureSurface) frame.blit(t.pictureSurface, { sx: 0, sy: 0, w: pic.width, h: pic.height, dx: pic.x, dy: pic.y })
    this.face.drawShoulder(frame)
    this.face.draw(frame)
    const text = MentatScreen.TEXT
    if (this.speech.showing) {
      this.speech.showing.forEach((line, i) => this.messageFont.draw(frame, line, text.x, text.y + i * text.line, { colours: { 1: 1, 31: 31 } }))
    } else if (this.speech.finished && t.question !== null && t.question !== undefined) {
      const q = MentatScreen.QUESTION
      frame.blit(this.misc, { sx: 0, sy: 0, w: q.width, h: q.height, dx: 0, dy: 0 })
      frame.blit(this.misc, { sx: 0, sy: q.height * (t.question + 1), w: q.name, h: q.height, dx: q.width, dy: 0 })
    }
    if (!this.speech.finished) return
    MentatScreen.BUTTONS.forEach((b, i) => {
      const name = t.buttons[i]
      const spot = this.spots[i]
      const down = spot && this.hotspots.held(spot, pointer.x, pointer.y)
      frame.blit(this.buttons.get(MentatScreen.SHAPES[name] + (down ? 1 : 0))!, { dx: b.x, dy: b.y })
    })
  }
}
