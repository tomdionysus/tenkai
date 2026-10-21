// The page's own shapes, shared by its parts: the view's state (which view, the click mode, the slot, the buttons
// taken out of the menus) and what a window is opened with.

import type { AsteroidView, BuildingView, Fitting, IconButton, K240View, Message, ShipOrdersView } from '../common/types.ts'
import type { Gui } from './Gui.ts'

/** The options of a window or a screen made with the Gui alone. */
export interface WithGui {
  gui: Gui
}

/**
 * The view as a window sees it: in a mission, where the server sends the corporation, the date, the market, the
 * known asteroids and the colonies; the asteroid watched may be none.
 */
export type PlayView = K240View & Required<Pick<K240View, 'race' | 'date' | 'day' | 'year' | 'corporation' | 'market' | 'asteroids' | 'colonies' | 'cover'>> & {
  watching: AsteroidView | null
}

/** Which view shows: the asteroid, its flat overlay, or the space around it. */
export type ViewMode = 'asteroid' | 'overlay' | 'space'

/** What a left click on the surface does. */
export type ClickMode = 'build' | 'demolish' | 'ships'

/** A button on the view: the slot button (first), or a menu's button taken out onto the view (icon 0: none yet). */
export interface ViewButton extends IconButton {
  slot: boolean
  pressed?: boolean
}

/** The version line's text and place, while it shows. */
export interface VersionLine {
  lines: string[]
  x: number
  y: number
}

/** The view's own state, shared by the input, the commands, the windows and the painting. */
export interface ViewState {
  mode: ViewMode
  click: ClickMode
  slot: number
  rotation: number
  names: boolean
  paths: boolean
  grid: boolean
  paused: boolean
  version: VersionLine | null
  /** The quick selection's asteroids on F1-F10 (slots, or null). */
  quick: (number | null)[]
  extracted: ViewButton[]
}

/**
 * A ship as a window is opened about it: one of the corporation's (in space or over an asteroid, with its `id`), a
 * fleet's member, or one in a colony's hangar (its `hangar` the kind, no `id`).
 */
export interface WindowShip {
  id?: number
  kind: string
  armour: number
  weapons?: Fitting[]
  hangar?: string
  at?: number | null
  orders?: ShipOrdersView | null
}

/** What a window is opened with (each window takes the fields it is about). */
export interface WindowOptions {
  building?: BuildingView | null
  ship?: WindowShip | null
  message?: Message | null
  imperial?: boolean
  saving?: boolean
  dock?: boolean
  picked?: boolean | number
  number?: number | null
  joining?: number
  order?: boolean
  group?: WindowShip[] | null
  slot?: number | null
}
