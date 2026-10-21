// A Mentat speaking, as the original shows it (OpenDUNE's GUI_Mentat_Show, GUI_Mentat_Display and GUI_Mentat_Loop;
// the Amiga's screen checked against the emulator's captures, build/shots/mentat): the Mentat's picture (MENTAT?.CPS)
// with the face coming alive (MentatFace), the subject's picture in the frame at (128, 48), 184 x 112, the shoulder
// drawn over its edge, and the text a sentence at a time across the top (MentatSpeech; NEW8P in its own colours). When
// the Mentat has finished, the buttons: Proceed and Repeat after a briefing (Repeat says it all again), or, after the
// Bene Gesserit's introduction of a house, the question "Do you wish to join House ...?" (MISC.ENG) with Yes and No.
// The screen's colours are the Mentat's (0 and 16-31) and the picture's (1-15). A full-screen ModalScreen between
// battles: it holds no game.

import { ModalScreen } from './ModalScreen.js'
import { MentatFace } from './MentatFace.js'
import { MentatSpeech } from './MentatSpeech.js'

export class MentatScreen extends ModalScreen {
  /**
   * @param {object} options
   * @param {GameEngine} options.engine
   * @param {Layout} options.layout
   * @param {Palette} options.palette The game palette
   * @param {object} options.mentats The Mentats by letter: `{ background, colours, shapes }`
   * @param {IndexedSheet} options.buttons MENTAT.ENG's buttons
   * @param {IndexedSurface} options.misc MISC.ENG (the question)
   * @param {IndexedFont} options.messageFont NEW8P
   * @param {PictureStore} options.store The subjects' pictures
   * @param {Orders} options.orders
   * @param {Page} options.browser The face's random
   */
  constructor ({ engine, layout, orders, browser, palette, mentats, buttons, misc, messageFont, store }) {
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

  static get PICTURE () { return { x: 128, y: 48, width: 184, height: 112 } }
  static get TEXT () { return { x: 4, y: 1, line: 11 } }
  static get BUTTONS () { return [{ x: 168, y: 168 }, { x: 240, y: 168 }] }
  // MENTAT.ENG's button shapes (each followed by its pressed one)
  static get SHAPES () { return { yes: 0, no: 2, exit: 4, proceed: 6, repeat: 8 } }
  // MISC.ENG: the question's start (208 x 24) and each house's name below it, 24 lines a house
  static get QUESTION () { return { width: 208, height: 24, name: 104 } }

  /**
   * Shows a Mentat speaking.
   * @param {object} talk
   * @param {string} talk.mentat 'A', 'H', 'O' or 'M'
   * @param {string} talk.picture The subject's picture (a WSA name), or null
   * @param {string} talk.text What the Mentat says
   * @param {string[]} talk.buttons Two of 'yes', 'no', 'proceed', 'repeat', in their order
   * @param {number} talk.question The house the question asks about (the introduction), or null
   * @param {function} talk.chosen Called with the button pressed
   * @param {string[]} talk.from The colours shown before, to fade from (optional)
   */
  async say (talk) {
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
      const shape = this.buttons.get(MentatScreen.SHAPES[name])
      return this.hotspots.add({ rect: [b.x, b.y, b.x + shape.width, b.y + shape.height], enabled: () => this.speech.finished, onClick: () => this.press(name), name })
    })
    this.ticks = 0
    this.show()
  }

  press (name) {
    if (name === 'repeat') return this.say(this.talk)
    // The screen stays until the campaign moves on (the next screen fades from its colours)
    const chosen = this.talk.chosen
    this.talk.chosen = null
    if (chosen) chosen(name)
  }

  /** A press anywhere: the buttons when they show; while the Mentat speaks, on to the next sentence. */
  click (x, y) {
    if (this.speech && !this.speech.finished) this.clicked = true
    return super.click(x, y)
  }

  update () {
    if (!this.talk) return
    this.ticks++
    this.speech.tick(this.ticks, this.clicked)
    this.clicked = false
    const p = this.pointer
    this.face.tick(this.speech.finished ? MentatSpeech.STILL : this.speech.mode, p.x, p.y)
  }

  paint (frame) {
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
      frame.blit(this.buttons.get(MentatScreen.SHAPES[name] + (down ? 1 : 0)), { dx: b.x, dy: b.y })
    })
  }
}
