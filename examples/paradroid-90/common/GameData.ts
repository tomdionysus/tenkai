// The original's data as the remake exported it (data): the object scripts, the fonts' layout and the inks, the
// ship's data, the tables and records, the object frames' sizes and the palettes a ship's decks are drawn in. No pictures: the server never draws (they are
// the clients', data/pictures/). Read once by whatever runs the game and given to the parts that use it.

import { Font } from './Font.ts'
import { Fonts } from './Fonts.ts'
import { Ink } from './Ink.ts'
import { Inks } from './Inks.ts'
import { ShipData } from './ShipData.ts'
import { GameTables } from './GameTables.ts'
import type { AlertData, FontsData, FrameData, OverlaysData, ScriptsData, ShipJson, TablesJson, TextsData, TypingData } from './types.ts'

/** A frame's size and offset, as the drawing takes them. */
export interface FrameSize {
  width: number
  height: number
  dx: number
  dy: number
}

/** The data files GameData is made from. */
export interface GameDataFiles {
  scripts: ScriptsData
  fonts: FontsData
  ship: ShipJson
  tables: TablesJson
  frames?: FrameData[]
  typing?: TypingData | null
  alert?: AlertData | null
  deckPalettes?: string[][]
  overlays?: Pick<OverlaysData, 'runs'>
  texts?: TextsData | null
}

export class GameData {
  declare typing: TypingData | null
  declare pictureRuns: Record<string, number[]>
  declare deckPalettes: string[][]
  declare alert: AlertData | null
  declare ship: ShipData
  declare tables: GameTables
  declare texts: TextsData | null
  declare scripts: ScriptsData
  declare fonts: Fonts
  declare inks: Inks
  declare frames: FrameSize[]

  /**
   * @param options
   * @param options.scripts the object scripts (scripts.json)
   * @param options.fonts the fonts and inks ({ fonts, inks }, fonts.json)
   * @param options.ship the ship's data (ship.json, see ShipData)
   * @param options.tables the original's tables and records (tables.json, see GameTables)
   * @param options.frames the frame table (frames.json)
   * @param options.typing what each screen types (typing.json)
   * @param options.alert the alert light's pulses (alert.json)
   * @param options.deckPalettes the six palettes a ship's decks are drawn in (deck-palettes.json)
   * @param options.overlays the overlay pictures (overlays.json): the runs the furniture kinds take, by number
   * @param options.texts the texts by name (texts.json; each player keeps its own Texts made from them)
   */
  constructor ({ scripts, fonts, ship, tables, frames = [], typing = null, alert = null, deckPalettes = [], overlays = { runs: {} }, texts = null }: GameDataFiles) {
    this.typing = typing
    this.pictureRuns = overlays.runs
    this.deckPalettes = deckPalettes
    this.alert = alert
    this.ship = new ShipData(ship)
    this.tables = new GameTables(tables)
    this.texts = texts
    this.scripts = scripts
    this.fonts = new Fonts(fonts.fonts.map((f) => Font.exported(f)))
    this.inks = new Inks(fonts.inks.map((k) => Ink.exported(k)))
    this.frames = frames.map(({ w, h, dx, dy }) => ({ width: w, height: h, dx, dy }))
  }

  /**
   * The data read through a function that gives a data file's text by its name (so the game needs no file system).
   * The files are the exporters' (tools/export), of the shapes common/types.ts gives them.
   * @param text (file) => its text
   */
  static read (text: (file: string) => string): GameData {
    const json = <T>(file: string): T => JSON.parse(text(file)) as T
    return new GameData({ scripts: json('scripts.json'), fonts: json('fonts.json'), ship: json('ship.json'), tables: json('tables.json'), frames: json('frames.json'), typing: json('typing.json'), alert: json('alert.json'), deckPalettes: json('deck-palettes.json'), overlays: json('overlays.json'), texts: json('texts.json') })
  }
}
