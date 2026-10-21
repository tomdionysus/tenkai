// The Options window's Game controls, in the Amiga original's window (captured in the emulator): the Options box at
// (40, 48), 240 wide, the title centred at line 55, a row every 17 lines from line 70, each its name ending at x 182
// and its setting in a raised button 80 x 15 at x 192 (from 4 in and 3 down), and Previous 136 x 15 at (136, 158)
// going back to the Options window. Clicking a setting changes it. The remake's rows in place of the
// original's (music, sounds, game speed, hints, auto scroll, which the remake has not): Full screen is ON or OFF, and Zoom, the
// screen's pixels to a game pixel (Display); the box closes up for the rows it has not. A see-through ModalScreen
// as big as the original's screen, its settings and Previous WindowButtons; it holds a one-person game as the
// Options window does (HoldPolicy).

import { ModalScreen } from './ModalScreen.js'
import { WindowButtons } from './WindowButtons.js'

export class GameControlsScreen extends ModalScreen {
  /**
   * @param {object} options
   * @param {GameEngine} options.engine
   * @param {Layout} options.layout
   * @param {object} options.strings DUNE.ENG
   * @param {Orders} options.orders
   * @param {object} options.palettes The play screen's palettes
   * @param {HoldPolicy} options.policy
   * @param {Display} options.display The zoom and full screen
   * @param {WindowArt} options.art
   * @param {function} options.back Previous: the Options window again
   */
  constructor ({ engine, layout, strings, orders, palettes, policy, display, art, back }) {
    super({ engine, layout, orders, width: 320, height: 200, transparent: true, palettes, why: 'options', policy })
    this.strings = strings
    this.display = display
    this.back = back
    this.art = art
    this.buttons = new WindowButtons({ hotspots: this.hotspots, art, strings })
    this.rows = [
      { name: 'Full screen is', value: () => this.onOff(this.display.fullscreen), act: () => this.display.toggleFullscreen() },
      { name: 'Zoom', value: () => 'x' + this.display.current(), act: () => this.display.next() }
    ]
  }

  // DUNE.ENG
  static get TITLE () { return 94 }
  static get PREVIOUS () { return 102 }
  static get ON () { return 105 }
  static get OFF () { return 106 }
  static get ROWS () { return 5 }
  // The layout, from the original's screen
  static get BOX () { return { x: 40, y: 48, width: 240, height: 134 } }
  static get TITLE_Y () { return 55 }
  static get ROW () { return { y: 70, step: 17, nameEnd: 182, x: 192, width: 80, height: 15 } }
  static get PREVIOUS_BUTTON () { return { x: 136, y: 158, width: 136, height: 15 } }

  onOff (on) {
    return this.strings[on ? GameControlsScreen.ON : GameControlsScreen.OFF] || ''
  }

  show () {
    this.buttons.show(this.arrange())
    super.show()
  }

  /** How many lines the box closes up by for the rows it has not. */
  get gone () {
    return (GameControlsScreen.ROWS - this.rows.length) * GameControlsScreen.ROW.step
  }

  /** The buttons: each row's setting, then Previous. */
  arrange () {
    const r = GameControlsScreen.ROW
    const p = GameControlsScreen.PREVIOUS_BUTTON
    const settings = this.rows.map((row, i) => ({ text: '', row, x: r.x, y: r.y + i * r.step, width: r.width, height: r.height, act: row.act }))
    return settings.concat([{ text: GameControlsScreen.PREVIOUS, x: p.x, y: p.y - this.gone, width: p.width, height: p.height, centred: true, act: () => { this.close(); this.back() } }])
  }

  paint (frame) {
    frame.clear()
    const art = this.art
    const box = GameControlsScreen.BOX
    art.raised(frame, box.x, box.y, box.width, box.height - this.gone)
    art.centre(frame, this.strings[GameControlsScreen.TITLE] || '', box.x + (box.width >> 1), GameControlsScreen.TITLE_Y)
    const r = GameControlsScreen.ROW
    this.rows.forEach((row, i) => art.right(frame, row.name, r.nameEnd, r.y + i * r.step + 3))
    // The settings' words follow the display
    for (const b of this.buttons.buttons) if (b.row) b.text = b.row.value()
    this.buttons.draw(frame)
  }
}
