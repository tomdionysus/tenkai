// The Options window the top bar's OPTIONS opens, as the Amiga original shows it (captured in the emulator): a raised
// box at (40, 48), 240 x 134, the title centred at line 55, five buttons 208 x 15 from (56, 71) a button every 17
// lines, and Quit playing and Continue game side by side at line 158, each button raised, its words from 4 in and 3
// down; all in the play screen's palette, the words green with their shadow (NEW8P, as the hints). Restart
// scenario and Pick another house ask first, in the original's confirmation: a raised box at (8, 72), 304 x 52, the
// question centred at line 81, Yes and No 72 x 15 at (16, 102) and (232, 102). Load a game and Save this game open
// their screen (SaveLoadScreen), Game controls its window (GameControlsScreen). In a game of several people Load a game, Restart scenario and Pick another house do
// not show (the window closes up the gap): they would end the game for everyone. Quit playing is not done yet
// (TODO 03h). A see-through ModalScreen as big as the play screen; its buttons are WindowButtons;
// it holds a one-person game as the original does, and never a game of several (HoldPolicy).

import type { GameEngine, IndexedSurface } from '../../../index.ts'
import type { Box, Order } from '../common/types.ts'
import { ModalScreen } from './ModalScreen.ts'
import type { ScreenPalettes } from './ModalScreen.ts'
import { WindowButtons } from './WindowButtons.ts'
import type { WindowButton } from './WindowButtons.ts'
import type { Battle } from './Battle.ts'
import type { HoldPolicy } from './HoldPolicy.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'
import type { WindowArt } from './WindowArt.ts'

/** The options of an {@link OptionsScreen}. */
export interface OptionsScreenOptions {
  engine: GameEngine
  layout: Layout
  strings: string[]
  orders: Orders
  palettes: ScreenPalettes
  battle: Battle
  policy: HoldPolicy
  art: WindowArt
  saveLoad: (saving: boolean) => void
  controls: () => void
}

export class OptionsScreen extends ModalScreen {
  declare strings: string[]
  declare battle: Battle
  declare saveLoad: (saving: boolean) => void
  declare controls: () => void
  declare art: WindowArt
  declare buttons: WindowButtons
  /** The question asked (a DUNE.ENG number), or null */
  declare asking: number | null
  /** The window's box (shorter by the rows it has not) */
  declare box: Box

  /**
   * @param options
   * @param options.engine
   * @param options.layout
   * @param options.strings DUNE.ENG
   * @param options.orders
   * @param options.palettes The play screen's palettes
   * @param options.battle How many people play the game (more than one: no restart)
   * @param options.policy
   * @param options.art
   * @param options.saveLoad `(saving)`: the Load a game or Save this game screen opened
   * @param options.controls The Game controls window opened
   */
  constructor ({ engine, layout, strings, orders, palettes, battle, policy, art, saveLoad, controls }: OptionsScreenOptions) {
    super({ engine, layout, orders, width: layout.width, height: layout.height, transparent: true, palettes, why: 'options', policy })
    this.strings = strings
    this.battle = battle
    this.saveLoad = saveLoad
    this.controls = controls
    this.art = art
    this.buttons = new WindowButtons({ hotspots: this.hotspots, art, strings })
    this.asking = null
    this.box = OptionsScreen.BOX
  }

  // DUNE.ENG
  static get TITLE () { return 91 }
  static get LOAD () { return 92 }
  static get SAVE () { return 93 }
  static get CONTROLS () { return 94 }
  static get QUIT () { return 95 }
  static get CONTINUE () { return 96 }
  static get RESTART () { return 103 }
  static get PICK_HOUSE () { return 104 }
  static get YES () { return 107 }
  static get NO () { return 108 }
  static get SURE_RESTART () { return 118 }
  static get SURE_PICK_HOUSE () { return 119 }
  // The layout, from the original's screen
  static get BOX (): Box { return { x: 40, y: 48, width: 240, height: 134 } }
  static get TITLE_Y () { return 55 }
  static get BUTTON (): Box & { step: number } { return { x: 56, y: 71, width: 208, height: 15, step: 17 } }
  static get BOTTOM_Y () { return 158 }
  static get ASK () { return { x: 8, y: 72, width: 304, height: 52, question: 81, yes: 16, no: 232, answers: 102, answer: 72 } }
  static get ROWS () { return 5 }
  // The rows only one person's game has
  static get ONE_PERSON (): number[] { return [OptionsScreen.LOAD, OptionsScreen.RESTART, OptionsScreen.PICK_HOUSE] }

  /** Opens the window on its rows. */
  show (): void {
    this.asking = null
    this.buttons.show(this.arrange())
    super.show()
  }

  /** The buttons: the five rows (Load, Restart and Pick another house only for one person), then Quit and Continue. */
  arrange (): WindowButton[] {
    const b = OptionsScreen.BUTTON
    const one = this.battle.people <= 1
    const rows: [number, () => void][] = [
      [OptionsScreen.LOAD, () => { this.close(); this.saveLoad(false) }],
      [OptionsScreen.SAVE, () => { this.close(); this.saveLoad(true) }],
      [OptionsScreen.CONTROLS, () => { this.close(); this.controls() }],
      [OptionsScreen.RESTART, () => this.ask(OptionsScreen.SURE_RESTART, { order: 'restart' })],
      [OptionsScreen.PICK_HOUSE, () => this.ask(OptionsScreen.SURE_PICK_HOUSE, { order: 'pickhouse' })]
    ]
    const shown = rows.filter(([text]) => one || !OptionsScreen.ONE_PERSON.includes(text))
    const out: WindowButton[] = shown.map(([text, act], i) => ({ text, act, x: b.x, y: b.y + i * b.step, width: b.width, height: b.height }))
    const gone = OptionsScreen.ROWS - shown.length
    const bottom = OptionsScreen.BOTTOM_Y - gone * b.step
    const half = b.width >> 1
    out.push({ text: OptionsScreen.QUIT, act: null, x: b.x, y: bottom, width: half, height: b.height })
    out.push({ text: OptionsScreen.CONTINUE, act: () => this.close(), x: b.x + half, y: bottom, width: half, height: b.height })
    this.box = Object.assign({}, OptionsScreen.BOX, { height: OptionsScreen.BOX.height - gone * b.step })
    return out
  }

  /** The original's confirmation: Yes sends the order and closes, No goes back to the window. */
  ask (question: number, order: Order): void {
    const a = OptionsScreen.ASK
    const h = OptionsScreen.BUTTON.height
    this.asking = question
    this.buttons.show([
      { text: OptionsScreen.YES, act: () => { this.orders.send(order); this.close() }, x: a.yes, y: a.answers, width: a.answer, height: h, centred: true },
      { text: OptionsScreen.NO, act: () => { this.asking = null; this.buttons.show(this.arrange()) }, x: a.no, y: a.answers, width: a.answer, height: h, centred: true }
    ])
  }

  paint (frame: IndexedSurface): void {
    frame.clear()
    if (this.asking !== null) {
      const a = OptionsScreen.ASK
      this.art.raised(frame, a.x, a.y, a.width, a.height)
      this.art.centre(frame, this.strings[this.asking] || '', a.x + (a.width >> 1), a.question)
      this.buttons.draw(frame)
      return
    }
    const box = this.box
    this.art.raised(frame, box.x, box.y, box.width, box.height)
    this.art.centre(frame, this.strings[OptionsScreen.TITLE] || '', box.x + (box.width >> 1), OptionsScreen.TITLE_Y)
    this.buttons.draw(frame)
  }
}
