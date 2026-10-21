// What each icon of the menus does (the same icon taken out of a menu onto the view does the same): open a sub-menu,
// a window or a full screen, change the view's mode, pause. Answers a sub-menu's name for the menu to open, 'stay'
// to keep the menu open (the overlay's switch), or nothing.

import type { Gui } from './Gui.ts'
import type { MenuAnswer } from './PopupMenu.ts'
import type { ViewState } from './types.ts'

/** What the commands open. */
export interface CommandOpeners {
  window (name: string): void
  setup (): void
  sciTek (): void
  beltMap (): void
  asteroidView (): void
  spyMap (): void
  pause (): void
}

/** The options of {@link Commands}. */
export interface CommandsOptions {
  gui: Gui
  view: ViewState
  open: CommandOpeners
}

export class Commands {
  declare gui: Gui
  declare view: ViewState
  declare open: CommandOpeners

  /**
   * @param options
   * @param options.gui
   * @param options.view The page's view state (mode, click mode, names on the map...)
   * @param options.open { window(name), setup(), sciTek(), beltMap(), asteroidView(), spyMap(), pause() }
   */
  constructor ({ gui, view, open }: CommandsOptions) {
    this.gui = gui
    this.view = view
    this.open = open
  }

  run (icon: number): MenuAnswer {
    const v = this.view
    switch (icon) {
      case 1: this.open.setup(); return
      case 8: return 'reports'
      case 3: return 'military'
      case 4: return 'view'
      case 26: return 'options'
      case 39: this.open.beltMap(); return
      case 22: this.open.asteroidView(); return
      case 7:
        v.click = v.click === 'demolish' ? 'build' : 'demolish'
        return
      case 20:
        v.click = v.click === 'ships' ? 'build' : 'ships'
        return
      case 6: this.open.window('engineering'); return
      case 32: this.open.pause(); return
      case 30: this.open.spyMap(); return
      case 29: this.open.window('colonyAnalysis'); return
      case 28: this.open.window('geologicalSurvey'); return
      case 16: this.open.sciTek(); return
      case 14: this.open.window('blueprints'); return
      case 5: this.open.window('fleets'); return
      case 17: this.open.window('missileControl'); return
      case 27: this.open.window('quickSelection'); return
      case 46: this.open.window('colonySummary'); return
      case 18: this.open.window('asteroidEngines'); return
      case 35: v.rotation = (v.rotation + 1) & 3; return
      case 36: v.rotation = (v.rotation + 3) & 3; return
      case 37:
      case 38:
        v.mode = v.mode === 'overlay' ? 'asteroid' : 'overlay'
        return 'stay'
      case 43:
        v.mode = v.mode === 'space' ? 'asteroid' : 'space'
        v.click = v.mode === 'space' ? 'ships' : 'build'
        return
      case 12:
        v.names = !v.names
        return
      case 44:
        v.paths = !v.paths
        return
      case 11:
        v.grid = !v.grid
        return
      case 21:
        this.open.beltMap()
    }
  }
}
