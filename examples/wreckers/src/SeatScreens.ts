// The player's screens as the server has them: the game control menu, the long range scanner, the data terminal
// and the promotion letter opened and closed when the server's state changes (not when the page's does, so its own
// closing never races the server); the menu's own passes; what a screen's result asks of the game (sounds, the
// tune, leaving, NEW); and a click on a quit icon, which leaves as the Q key does.

import { FrameClock } from '../../../index.ts'
import type { PlayerView } from './PlayerView.ts'
import type { GameMenu } from './GameMenu.ts'
import type { Scanner } from './Scanner.ts'
import type { TerminalScreen } from './TerminalScreen.ts'
import type { PromotionLetter } from './PromotionLetter.ts'
import type { GameSound } from './GameSound.ts'
import type { Orders } from './Orders.ts'
import type { ScreenResult } from '../common/types.ts'


/** The player's screens that the server opens and closes, as last seen. */
interface SeenScreens {
  menu?: boolean
  scanner?: boolean
  terminal?: boolean
  letter?: boolean
}

/** The parts of a {@link SeatScreens}. */
export interface SeatScreensParts {
  view: PlayerView
  menu: GameMenu
  scanner: Scanner
  terminal: TerminalScreen
  letter: PromotionLetter
  sound: GameSound
  orders: Orders
  tickTime: number
  onNewGame: () => void
}

export class SeatScreens {
  declare view: PlayerView
  declare menu: GameMenu
  declare scanner: Scanner
  declare terminal: TerminalScreen
  declare letter: PromotionLetter
  declare sound: GameSound
  declare orders: Orders
  declare onNewGame: () => void
  declare menuClock: FrameClock
  declare seen: SeenScreens

  /**
   * @param parts
   * @param parts.view
   * @param parts.menu
   * @param parts.scanner
   * @param parts.terminal
   * @param parts.letter
   * @param parts.sound
   * @param parts.orders
   * @param parts.tickTime The menu's passes, one a logic tick (seconds)
   * @param parts.onNewGame `onNewGame()`: NEW chosen on the menu
   */
  constructor ({ view, menu, scanner, terminal, letter, sound, orders, tickTime, onNewGame }: SeatScreensParts) {
    this.view = view
    this.menu = menu
    this.scanner = scanner
    this.terminal = terminal
    this.letter = letter
    this.sound = sound
    this.orders = orders
    this.onNewGame = onNewGame
    // The menu's own passes (14 in 50 frames in the emulator, so about a logic tick each), the game going on under it
    this.menuClock = new FrameClock(1 / tickTime)
    this.seen = {}
  }

  /** The menu or the scanner, whichever shows (their own keys go to it), or null. */
  get showing (): GameMenu | Scanner | null {
    return this.menu.showing ? this.menu : this.scanner.showing ? this.scanner : null
  }

  /** Whether the officer is held standing: the menu shows, or the letter (which reads its own keys). */
  get holding (): boolean {
    return this.menu.showing || !this.letter.done
  }

  /** The screens opened and closed as the server's state says. */
  follow (): void {
    const s = this.view.seat.screen
    const was = this.seen
    if (s.menu && !was.menu) this.openMenuPage()
    if (!s.menu && was.menu) this.menu.showing = false
    if (s.scanner && !was.scanner) {
      this.result(this.scanner.open())
      this.scanner.tick({ spores: this.view.station.aliens.spores })
    }
    if (!s.scanner && was.scanner) this.scanner.showing = false
    if (!s.terminal && was.terminal) {
      this.sound.stopTune()
      this.sound.effect(0x16, 2)
      this.orders.waitRelease()
    }
    if (!s.letter && was.letter) this.letter.end()
    this.seen = { menu: s.menu, scanner: s.scanner, terminal: s.terminal, letter: s.letter }
  }

  /** The menu's first page, afresh. */
  openMenuPage (): void {
    this.menuClock.reset()
    this.result(this.menu.open())
    this.menu.tick()
  }

  /** One frame: the menu's passes while it shows. */
  update (dt: number): void {
    if (!this.menu.showing) return
    for (let n = this.menuClock.frames(dt); n > 0; n--) this.menu.tick()
  }

  /** After a logic tick: the terminal types on, the scanner follows the spores. */
  afterTick (): void {
    if (this.view.terminalOpen) this.terminal.update(this.view.terminalState())
    if (this.scanner.showing) this.result(this.scanner.tick({ spores: this.view.station.aliens.spores }))
  }

  /** What the menu or the scanner asks of the game: sounds, the tune, leaving, and the menu's buttons. */
  result (r: Partial<ScreenResult> | null | undefined): void {
    if (!r) return
    for (const s of r.sounds || []) {
      if (s.stop) this.sound.silence()
      else this.sound.effect(s.id, s.channel)
    }
    if (r.tune === 0) this.sound.playTune(0)
    if (r.quit) this.orders.waitRelease()
    if (r.newGame) this.onNewGame()
  }

  /** A click on the menu or the scanner: as a result, and its quit icon leaves as the Q key does. */
  click (r: Partial<ScreenResult> | null | undefined): void {
    this.result(r)
    if (r && r.quit) this.orders.key('quit')
  }
}
