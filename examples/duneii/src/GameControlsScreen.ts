// The Options window's Game controls, in the Amiga original's window (captured in the emulator): the Options box at
// (40, 48), 240 wide, the title centred at line 55, a row every 17 lines from line 70, each its name ending at x 182
// and its setting in a raised button 80 x 15 at x 192 (from 4 in and 3 down), and Previous 136 x 15 at (136, 158)
// going back to the Options window. Clicking a setting changes it. The remake's rows in place of the
// original's (music, sounds, game speed, hints, auto scroll, which the remake has not): Full screen is ON or OFF, and Zoom, the
// screen's pixels to a game pixel (Display); the box closes up for the rows it has not. A see-through ModalScreen
// as big as the original's screen, its settings and Previous WindowButtons; it holds a one-person game as the
// Options window does (HoldPolicy).

import type { GameEngine, IndexedSurface } from '../../../index.ts'
import type { Box } from '../common/types.ts'
import { ModalScreen } from './ModalScreen.ts'
import type { ScreenPalettes } from './ModalScreen.ts'
import { WindowButtons } from './WindowButtons.ts'
import type { WindowButton } from './WindowButtons.ts'
import type { Display } from './Display.ts'
import type { HoldPolicy } from './HoldPolicy.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'
import type { WindowArt } from './WindowArt.ts'

/** A setting's row: its name, its value's words now, and what a press on it does. */
export interface ControlRow {
  name: string
  value: () => string
  act: () => void
}

/** A button of the window: a setting's, or Previous. */
export interface ControlButton extends WindowButton {
  row?: ControlRow
}

/** The options of a {@link GameControlsScreen}. */
export interface GameControlsScreenOptions {
  engine: GameEngine
  layout: Layout
  strings: string[]
  orders: Orders
  palettes: ScreenPalettes
  policy: HoldPolicy
  display: Display
  art: WindowArt
  back: () => void
}

export class GameControlsScreen extends ModalScreen {
  declare strings: string[]
  declare display: Display
  declare back: () => void
  declare art: WindowArt
  declare buttons: WindowButtons<ControlButton>
  declare rows: ControlRow[]

  /**
   * @param options
   * @param options.engine
   * @param options.layout
   * @param options.strings DUNE.ENG
   * @param options.orders
   * @param options.palettes The play screen's palettes
   * @param options.policy
   * @param options.display The zoom and full screen
   * @param options.art
   * @param options.back Previous: the Options window again
   */
  constructor ({ engine, layout, strings, orders, palettes, policy, display, art, back }: GameControlsScreenOptions) {
    super({ engine, layout, orders, width: 320, height: 200, transparent: true, palettes, why: 'options', policy })
    this.strings = strings
    this.display = display
    this.back = back
    this.art = art
    this.buttons = new WindowButtons<ControlButton>({ hotspots: this.hotspots, art, strings })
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
  static get BOX (): Box { return { x: 40, y: 48, width: 240, height: 134 } }
  static get TITLE_Y () { return 55 }
  static get ROW (): { y: number, step: number, nameEnd: number, x: number, width: number, height: number } { return { y: 70, step: 17, nameEnd: 182, x: 192, width: 80, height: 15 } }
  static get PREVIOUS_BUTTON (): Box { return { x: 136, y: 158, width: 136, height: 15 } }

  onOff (on: boolean): string {
    return this.strings[on ? GameControlsScreen.ON : GameControlsScreen.OFF] || ''
  }

  show (): void {
    this.buttons.show(this.arrange())
    super.show()
  }

  /** How many lines the box closes up by for the rows it has not. */
  get gone (): number {
    return (GameControlsScreen.ROWS - this.rows.length) * GameControlsScreen.ROW.step
  }

  /** The buttons: each row's setting, then Previous. */
  arrange (): ControlButton[] {
    const r = GameControlsScreen.ROW
    const p = GameControlsScreen.PREVIOUS_BUTTON
    const settings: ControlButton[] = this.rows.map((row, i) => ({ text: '', row, x: r.x, y: r.y + i * r.step, width: r.width, height: r.height, act: row.act }))
    return settings.concat([{ text: GameControlsScreen.PREVIOUS, x: p.x, y: p.y - this.gone, width: p.width, height: p.height, centred: true, act: () => { this.close(); this.back() } }])
  }

  paint (frame: IndexedSurface): void {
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
