// The Options window's Load a game and Save this game, as the Amiga original shows them (captured in the emulator):
// a raised box at (24, 40), 288 x 148, its question centred at line 47 (Select a saved game to load: / Select a
// position to save to:), the saved games as raised rows 256 x 15 from (40, 79), a row every 17 lines, their names
// from 4 in and 3 down (and [ EMPTY SLOT ] after them for saving, while there is room), or There are no saved games
// to load. at (41, 83), and Cancel 96 x 15 at (200, 166); in the play screen's palette, the words green with their
// shadow (NEW8P). Loading a game is its row clicked; saving, its row clicked and its name typed into it (Enter
// saves, Escape stops). The server keeps the slots (SaveSlots) and sends their names with the state. A see-through
// ModalScreen as big as the play screen, its rows and Cancel WindowButtons; it holds a one-person game, as the
// Options window does (HoldPolicy).

import { NameEntry } from '../../../index.ts'
import type { GameEngine, IndexedSurface, Page } from '../../../index.ts'
import type { Box } from '../common/types.ts'
import { ModalScreen } from './ModalScreen.ts'
import type { ScreenPalettes } from './ModalScreen.ts'
import { WindowButtons } from './WindowButtons.ts'
import type { WindowButton } from './WindowButtons.ts'
import type { Battle } from './Battle.ts'
import type { HoldPolicy } from './HoldPolicy.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'
import type { WindowArt } from './WindowArt.ts'

/** A row of the window: a slot, its game's name (null for the empty slot), and where. */
export interface SaveRow {
  slot: number
  name: string | null
  x: number
  y: number
}

/** A button of the window: a row's, or Cancel. */
export interface SaveButton extends WindowButton {
  row?: SaveRow
}

/** A name being typed into a slot. */
export interface Typing {
  slot: number
  entry: NameEntry
}

/** The options of a {@link SaveLoadScreen}. */
export interface SaveLoadScreenOptions {
  engine: GameEngine
  layout: Layout
  strings: string[]
  orders: Orders
  palettes: ScreenPalettes
  battle: Battle
  policy: HoldPolicy
  browser: Page
  art: WindowArt
}

export class SaveLoadScreen extends ModalScreen {
  declare strings: string[]
  declare battle: Battle
  declare browser: Page
  declare art: WindowArt
  declare buttons: WindowButtons<SaveButton>
  /** Whether it saves (else loads) */
  declare saving: boolean
  /** The name being typed, or null */
  declare typing: Typing | null

  /**
   * @param options
   * @param options.engine
   * @param options.layout
   * @param options.strings DUNE.ENG
   * @param options.orders
   * @param options.palettes The play screen's palettes
   * @param options.battle The saved games, [{ slot, name }]
   * @param options.policy
   * @param options.browser The clock, for the cursor's blink
   * @param options.art
   */
  constructor ({ engine, layout, strings, orders, palettes, battle, policy, browser, art }: SaveLoadScreenOptions) {
    super({ engine, layout, orders, width: layout.width, height: layout.height, transparent: true, palettes, why: 'options', policy })
    this.strings = strings
    this.battle = battle
    this.browser = browser
    this.art = art
    this.buttons = new WindowButtons<SaveButton>({ hotspots: this.hotspots, art, strings })
    this.saving = false
    this.typing = null
  }

  // DUNE.ENG
  static get LOAD_QUESTION () { return 97 }
  static get SAVE_QUESTION () { return 98 }
  static get NO_SAVES () { return 337 }
  static get EMPTY_SLOT () { return 99 }
  static get CANCEL () { return 30 }
  static get SLOTS () { return 5 }
  static get NAME () { return 32 }
  // The layout, from the original's screen
  static get BOX (): Box { return { x: 24, y: 40, width: 288, height: 148 } }
  static get QUESTION_Y () { return 47 }
  static get ROW (): Box & { step: number } { return { x: 40, y: 79, width: 256, height: 15, step: 17 } }
  static get NONE (): { x: number, y: number } { return { x: 41, y: 83 } }
  static get CANCEL_BUTTON (): Box { return { x: 200, y: 166, width: 96, height: 15 } }
  static get BLINK_MS () { return 300 }

  /** Opens it, to save (true) or to load. */
  // @ts-expect-error The window's own open, in place of ModalScreen's open (whether it is open), which nothing asks of it
  open (saving: boolean): void {
    this.saving = saving
    this.typing = null
    this.buttons.show(this.arrange())
    super.show()
  }

  close (): void {
    this.stopTyping()
    super.close()
  }

  /** The rows: the saved games, and for saving an empty slot after them while there is room. */
  rows (): SaveRow[] {
    const r = SaveLoadScreen.ROW
    const saves = this.battle.saves.slice().sort((a, b) => a.slot - b.slot)
    const out: SaveRow[] = saves.map((s, i) => ({ slot: s.slot, name: s.name, x: r.x, y: r.y + i * r.step }))
    if (this.saving && saves.length < SaveLoadScreen.SLOTS) {
      let free = 0
      while (saves.some((s) => s.slot === free)) free++
      out.push({ slot: free, name: null, x: r.x, y: r.y + saves.length * r.step })
    }
    return out
  }

  /** The buttons: a row a saved game (and the empty slot), then Cancel. */
  arrange (): SaveButton[] {
    const r = SaveLoadScreen.ROW
    const c = SaveLoadScreen.CANCEL_BUTTON
    const rows: SaveButton[] = this.rows().map((row) => ({ text: '', row, x: row.x, y: row.y, width: r.width, height: r.height, act: () => this.pick(row) }))
    return rows.concat([{ text: SaveLoadScreen.CANCEL, x: c.x, y: c.y, width: c.width, height: c.height, centred: true, act: () => this.close() }])
  }

  /** A row pressed: its game loaded, or for saving a name typed into it. */
  pick (row: SaveRow): void {
    if (!this.saving) {
      this.orders.send({ order: 'load', slot: row.slot })
      this.close()
    } else if (!this.typing || this.typing.slot !== row.slot) {
      // The name typed as the browser gives the keys (any character, the shift as it says), up to the original's length
      this.typing = { slot: row.slot, entry: new NameEntry({ longest: SaveLoadScreen.NAME, upper: false, fromKey: true }) }
      this.typing.entry.begin(row.name || '')
    }
  }

  /** A key while a name is typed (the engine's, as the top screen): letters added, Backspace, Enter saves, Escape stops. */
  key (e: KeyboardEvent): boolean {
    if (!this.typing) return false
    switch (this.typing.entry.key(e.code, e.key)) {
      case 'done':
        this.orders.send({ order: 'save', slot: this.typing.slot, name: this.typing.entry.text })
        this.close()
        break
      case 'cancelled':
        this.stopTyping()
        break
    }
    return true
  }

  stopTyping (): void {
    this.typing = null
  }

  /** A row's words: the name being typed with its blinking cursor, [ EMPTY SLOT ], or the game's name. */
  wordsOf (row: SaveRow): string {
    const strings = this.strings
    if (this.typing && this.typing.slot === row.slot) return this.typing.entry.text + ((Math.floor(this.browser.now() / SaveLoadScreen.BLINK_MS) & 1) ? '_' : '')
    return row.name === null ? strings[SaveLoadScreen.EMPTY_SLOT] || '' : row.name
  }

  paint (frame: IndexedSurface): void {
    frame.clear()
    const strings = this.strings
    const box = SaveLoadScreen.BOX
    this.art.raised(frame, box.x, box.y, box.width, box.height)
    this.art.centre(frame, strings[this.saving ? SaveLoadScreen.SAVE_QUESTION : SaveLoadScreen.LOAD_QUESTION] || '', box.x + (box.width >> 1), SaveLoadScreen.QUESTION_Y)
    // The rows' words change as a name is typed
    for (const b of this.buttons.buttons) if (b.row) b.text = this.wordsOf(b.row)
    if (!this.rows().length) this.art.write(frame, strings[SaveLoadScreen.NO_SAVES] || '', SaveLoadScreen.NONE.x, SaveLoadScreen.NONE.y)
    this.buttons.draw(frame)
  }
}
