// Which full screen a player has open besides the map and information screens (MapScreenState): a bulb console
// (its bulb's number), the factory desk, a data terminal, the message archive, the game control menu or the long
// range scanner. The station's own rules read it: a console, the desk or a terminal keeps the officer standing; a
// full screen is drawn instead of the view (the original's random draws for what it draws then change); and only
// in play do characters come on screen.

import type { ScreenModeFields } from './types.ts'

/** What a full screen asks of the map and information screens: whether they show, and View Droid. */
export interface MapShowing {
  open: boolean
  view: boolean
}

export class ScreenMode {
  /** The bulb console showing (its bulb's number), or null. */
  declare console: number | null
  declare factory: boolean
  declare terminal: boolean
  declare archive: boolean
  declare menu: boolean
  declare scanner: boolean
  declare letter: boolean

  constructor () {
    this.console = null
    this.factory = false
    this.terminal = false
    this.archive = false
    this.menu = false
    this.scanner = false
    // A promotion letter shows (the game frozen)
    this.letter = false
  }

  /** A console, the factory desk or a terminal keeps the officer standing. */
  standing (): boolean {
    return this.console !== null || this.factory || this.terminal
  }

  /**
   * A full screen shows instead of the station view. (The factory desk is the remake's exception: its panel is
   * drawn over the live view.)
   */
  full (map: MapShowing): boolean {
    return (map.open && !map.view) || this.console !== null || this.terminal || this.archive || this.menu || this.scanner
  }

  /** Characters come on screen always: every screen is an overlay over the live game (the remake's). */
  streaming (map: MapShowing): boolean {
    return true
  }

  snapshot (): ScreenModeFields {
    const { console, factory, terminal, archive, menu, scanner, letter } = this
    return { console, factory, terminal, archive, menu, scanner, letter }
  }

  restore (s: ScreenModeFields): void {
    Object.assign(this, s)
  }
}
