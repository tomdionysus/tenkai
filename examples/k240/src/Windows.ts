// The windows of the game by name, each made the first time it is opened, and which window a building opens when
// clicked (by its kind's name). A window not made yet answers YOU CAN'T DO THAT! on the message line.

import type { BuildingView } from '../common/types.ts'
import type { FullScreen } from './FullScreen.ts'
import type { GameWindow } from './GameWindow.ts'
import type { Gui } from './Gui.ts'
import type { WindowOptions } from './types.ts'

/** A window by name: a GameWindow, or a full screen opened as one (the saved games'). */
export type AnyWindow = GameWindow | (FullScreen & { openWith (options: WindowOptions): void })

/** Makes a window, given the Gui. */
export type WindowMaker = (gui: Gui) => AnyWindow

/** The options of {@link Windows}. */
export interface WindowsOptions {
  gui: Gui
  makers: Record<string, WindowMaker>
}

export class Windows {
  declare gui: Gui
  declare makers: Record<string, WindowMaker>
  declare made: Record<string, AnyWindow>

  /**
   * @param options
   * @param options.gui
   * @param options.makers By window name: (gui) => a GameWindow with `openWith(options)`
   */
  constructor ({ gui, makers }: WindowsOptions) {
    this.gui = gui
    this.makers = makers
    this.made = {}
  }

  /** Which window a building opens, by its kind's name. */
  static get BY_BUILDING (): Record<string, string> {
    return {
      'LIVING QUARTERS': 'colonySummary',
      'LIFE SUPPORT': 'colonySummary',
      'C.P.U.': 'colonySummary',
      RESIBLOCK: 'colonySummary',
      'PROTECTED RESIBLOCK': 'colonySummary',
      'POWER STORE': 'powerFailures',
      'SOLAR PANEL': 'powerFailures',
      'SOLAR GENERATOR': 'powerFailures',
      POWERPLANT: 'powerFailures',
      'SOLAR MATRIX': 'powerFailures',
      'PROTECTED SOLAR MATRIX': 'powerFailures',
      'STORAGE FACILITY': 'storage',
      'STORAGE TOWER': 'storage',
      'PROTECTED STORAGE TOWER': 'storage',
      'SATELLITE SILO': 'satelliteConstruction',
      'ORE TELEPORTER': 'oreTeleporter',
      'GRAVITY NULLIFIER': 'gravityNullifier',
      'MISSILE SILO': 'weaponeering',
      'ASTEROID ENGINES': 'asteroidEngines',
      'COMMAND CENTRE': 'commandCentre',
      'CONSTRUCTION YARD': 'shipYard',
      'LANDING PAD': 'shipInventory'
    }
  }

  get (name: string): AnyWindow | null {
    if (!this.made[name] && this.makers[name]) this.made[name] = this.makers[name](this.gui)
    return this.made[name] || null
  }

  /** A window opened by name with what it is about (a building, a ship...). */
  open (name: string, options: WindowOptions = {}): AnyWindow | null {
    const w = this.get(name)
    if (!w) {
      this.gui.say(70)
      return null
    }
    if (w.openWith) w.openWith(options)
    // Only a GameWindow goes without openWith
    else (w as GameWindow).show()
    return w
  }

  /** The window a building opens (the aliens' living buildings: the colony summary), if any. */
  building (building: BuildingView, name: string): void {
    const window = Windows.BY_BUILDING[name]
    if (window) this.open(window, { building })
  }
}
