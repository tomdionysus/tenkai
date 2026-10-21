// A hint, as the original shows one (OpenDUNE's GUI_DisplayModalMessage; positions from the Amiga original's screen
// in the emulator): a light box at (8, 75), 232 wide and 11 lines a line of text (at least 3) plus 18 high, raised,
// with a sunken edge inside, the thing's picture at (15, 83) and the text (NEW8P, a pixel between letters) in green with its shadow from (49, 83),
// split as the original splits it at 170 pixels. It holds the game until a click, which counts only after 30 GUI ticks
// (a Tenkai MessageQueue: hints shown in turn). A ModalScreen as big as the play screen and see-through but for the
// box, in the play screen's palettes.

import { MessageQueue } from '../../../../index.js'
import { ModalScreen } from './ModalScreen.js'

export class HintBox extends ModalScreen {
  /**
   * @param {object} options
   * @param {GameEngine} options.engine
   * @param {Layout} options.layout
   * @param {IndexedFont} options.messageFont
   * @param {IndexedSheet} options.sprites The things' pictures
   * @param {Orders} options.orders The orders to the server (the pause)
   * @param {object} options.palettes The play screen's palettes
   */
  constructor ({ engine, layout, orders, palettes, messageFont, sprites }) {
    super({ engine, layout, orders, width: layout.width, height: layout.height, transparent: true, palettes, why: 'hint' })
    this.messageFont = messageFont
    this.sprites = sprites
    this.hints = new MessageQueue({ hold: HintBox.WAIT })
  }

  static get X () { return 8 }
  static get Y () { return 75 }
  static get WIDTH () { return 232 }
  static get LINE () { return 11 }
  static get TEXT_X () { return 49 }
  static get SPACING () { return 1 }
  static get WRAP () { return 170 }
  static get FILL () { return 16 }
  static get LIGHT () { return 28 }
  static get DARK () { return 20 }
  static get INK () { return 21 }
  static get SHADOW () { return 31 }
  static get WAIT () { return 30 }

  /** A hint to show (queued behind one showing); `closed` is called when it is clicked away. */
  show (text, sprite, closed = null) {
    if (this.hints.show({ lines: this.wrap(text), sprite }, closed)) super.show()
  }

  /** One GUI tick (the engine's step, as a Screen's). */
  update () {
    this.hints.step()
  }

  /** A click: the hint goes once its first 30 ticks have passed (the next one queued, if any). It takes every click. */
  click () {
    if (this.hints.dismiss() && !this.hints.open) this.close()
    return true
  }

  /**
   * The text in lines as the original splits it (OpenDUNE's GUI_SplitText): letters are taken while the line is
   * narrower than the wrap, so the one that reaches it is kept; then, unless a space or the end follows, the line
   * goes back to its last space. Carriage returns break lines too.
   */
  wrap (text) {
    const font = this.messageFont
    const chars = [...String(text)]
    const out = []
    let i = 0
    while (i < chars.length) {
      const start = i
      let width = 0
      while (width < HintBox.WRAP && i < chars.length && chars[i] !== '\r') width += font.measure(chars[i++], HintBox.SPACING)
      if (width >= HintBox.WRAP) while (i > start && i < chars.length && chars[i] !== ' ' && chars[i] !== '\r') i--
      out.push(chars.slice(start, i).join(''))
      i++
    }
    return out
  }

  paint (frame) {
    frame.clear()
    const hint = this.hints.current
    if (!hint) return
    const x = HintBox.X
    const y = HintBox.Y
    const w = HintBox.WIDTH
    const h = HintBox.LINE * Math.max(hint.lines.length, 3) + 18
    frame.fill(x, y, w, h, HintBox.FILL)
    // Raised: light top and left, dark bottom and right
    frame.fill(x, y, w, 1, HintBox.LIGHT)
    frame.fill(x, y, 1, h, HintBox.LIGHT)
    frame.fill(x + 1, y + h - 1, w - 1, 1, HintBox.DARK)
    frame.fill(x + w - 1, y + 1, 1, h - 1, HintBox.DARK)
    // Sunken inside: dark top and left, light bottom and right
    frame.fill(x + 4, y + 4, w - 8, 1, HintBox.DARK)
    frame.fill(x + 4, y + 4, 1, h - 8, HintBox.DARK)
    frame.fill(x + 5, y + h - 5, w - 9, 1, HintBox.LIGHT)
    frame.fill(x + w - 5, y + 5, 1, h - 9, HintBox.LIGHT)
    if (hint.sprite >= 0 && hint.sprite !== 0xffff) this.sprites.draw(frame, hint.sprite, x + 7, y + 8)
    const font = this.messageFont
    hint.lines.forEach((line, i) => {
      font.draw(frame, line, HintBox.TEXT_X, y + 8 + i * HintBox.LINE, { colours: { 1: HintBox.INK, 31: HintBox.SHADOW }, spacing: HintBox.SPACING })
    })
  }
}
