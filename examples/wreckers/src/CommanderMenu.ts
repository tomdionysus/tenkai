// The commander screen and the officer dossier as one of the page's screens (a Tenkai Screen, shown over the game
// while a player chooses an officer): the officers' portraits, DECEASED, PLAYER n over one another player plays and
// AWAKE over one no one plays (src/CommanderScreen.ts), the '?' under a portrait opening his dossier
// (src/Dossier.ts), select or 1, 2, 3 choosing him. With the game over (or the server gone), any choice starts
// again.

import { Screen, Hotspots, FrameClock } from '../../../index.ts'
import type { BitmapFont, Input } from '../../../index.ts'
import type { CommanderOfficers, CommanderScreen } from './CommanderScreen.ts'
import type { Dossier } from './Dossier.ts'

/** The officers as the commander menu reads them: alive, their ranks and their saved stats. */
export interface MenuOfficers extends CommanderOfficers {
  rank: number[]
  saved: number[][]
}

/** What the commander menu asks of the game (src/CommanderLobby.ts). */
export interface CommanderHost {
  officers (): MenuOfficers
  takenBy (k: number): number | null
  playable (k: number): boolean
  ended (): boolean
  choose (k: number): void
  restart (): void
}

/** The parts of a {@link CommanderMenu}. */
export interface CommanderMenuParts {
  screen: CommanderScreen
  dossier: Dossier
  label: BitmapFont
  host: CommanderHost
}

// A pass of the original's main loop on the frozen commander screen and dossier: 6 frames of 50 a second
const DOSSIER_PASSES_A_SECOND = 50 / 6

export class CommanderMenu extends Screen {
  declare screen: CommanderScreen
  declare dossier: Dossier
  declare label: BitmapFont
  declare host: CommanderHost
  declare clock: FrameClock
  declare picked: number | null
  declare hotspots: Hotspots

  /**
   * @param parts
   * @param parts.screen The commander screen's picture and buttons
   * @param parts.dossier The officer dossier
   * @param parts.label The large font, for the screen's labels
   * @param parts.host What the menu asks of the game (a Scene's `game` is its engine, so not that name): `officers()` (ranks, alive, saved stats),
   *   `takenBy(k)` (the other player who plays officer k, or null), `playable(k)` (awake and no one's),
   *   `ended()` (the game over or the server gone), `choose(k)` (wake officer k) and `restart()` (a new game)
   */
  constructor ({ screen, dossier, label, host }: CommanderMenuParts) {
    super({ hotspots: new Hotspots() })
    this.screen = screen
    this.dossier = dossier
    this.label = label
    this.host = host
    this.clock = new FrameClock(DOSSIER_PASSES_A_SECOND)
    this.picked = null
    this.addButtons()
  }

  // The commander screen's buttons (a '?' opens an officer's dossier, a select button chooses him) and the
  // dossier's pair (select chooses the officer shown, '?' goes back), each a group shown with its screen
  addButtons (): void {
    const h = this.hotspots
    const { select, query } = this.screen.buttons()
    select.forEach((rect, k) => h.add({ rect, group: 'commander', onClick: () => { this.picked = k } }))
    query.forEach((rect, k) => h.add({ rect, group: 'commander', onClick: () => this.openDossier(k) }))
    const dossier = this.dossier.buttons()
    h.add({ rect: dossier.select, group: 'dossier', onClick: () => { this.picked = this.dossier.officer; this.dossier.close() } })
    h.add({ rect: dossier.back, group: 'dossier', onClick: () => this.dossier.close() })
  }

  // Officer k's dossier, if he is alive
  openDossier (k: number): void {
    const officers = this.host.officers()
    if (!officers.alive[k]) return
    this.dossier.open(k, officers.rank[k], officers.saved[k].slice(0, 3))
    this.clock.reset()
    this.dossier.pass()
  }

  /** One step: the dossier typing on, then a choice by key (1, 2, 3) or by the last click. */
  update (dt: number, input: Input): void {
    if (this.dossier.showing) for (let n = this.clock.frames(dt); n > 0; n--) this.dossier.pass()
    const k = input.pressed('one') ? 0 : input.pressed('two') ? 1 : input.pressed('three') ? 2 : this.picked
    this.picked = null
    if (k === null || k === undefined) return
    const g = this.host
    if (g.ended()) return g.restart()
    // The server decides whether he can be woken; the page only asks
    this.dossier.close()
    g.choose(k)
  }

  /**
   * A click, in the original's pointer coordinates: the buttons of the dossier while it shows, else the commander
   * screen's. With the game over any click starts again. Every click is the menu's while it shows.
   */
  click (x: number, y: number): boolean {
    if (this.host.ended()) {
      this.picked = 0
      return true
    }
    const dossier = this.dossier.showing
    this.hotspots.setGroup('dossier', dossier)
    this.hotspots.setGroup('commander', !dossier)
    super.click(x, y)
    return true
  }

  /** The dossier, or the commander screen with its labels. */
  background (context: CanvasRenderingContext2D): void {
    if (this.dossier.showing) return this.dossier.draw(context)
    const g = this.host
    const ks = [0, 1, 2]
    this.screen.draw(context, g.officers(), ks.map((k) => g.takenBy(k)), this.label, ks.map((k) => g.playable(k)))
  }
}
