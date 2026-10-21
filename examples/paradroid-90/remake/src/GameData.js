// The original's data as the remake exported it (remake/data): the object scripts, the fonts' layout and the inks, the
// ship's data, the tables and records, the object frames' sizes and the palettes a ship's decks are drawn in. No pictures: the server never draws (they are
// the clients', remake/data/pictures/). Read once by whatever runs the game and given to the parts that use it.

import { Font } from './Font.js'
import { Fonts } from './Fonts.js'
import { Ink } from './Ink.js'
import { Inks } from './Inks.js'
import { ShipData } from './ShipData.js'
import { GameTables } from './GameTables.js'

export class GameData {
  /**
   * @param {object} options
   * @param {object} options.scripts the object scripts (scripts.json)
   * @param {object} options.fonts the fonts and inks ({ fonts, inks }, fonts.json)
   * @param {object} options.ship the ship's data (ship.json, see ShipData)
   * @param {object} options.tables the original's tables and records (tables.json, see GameTables)
   * @param {object[]} options.frames the frame table (frames.json)
   * @param {object} options.typing what each screen types (typing.json)
   * @param {object} options.alert the alert light's pulses (alert.json)
   * @param {string[][]} options.deckPalettes the six palettes a ship's decks are drawn in (deck-palettes.json)
   * @param {object} options.overlays the overlay pictures (overlays.json): the runs the furniture kinds take, by number
   * @param {object} options.texts the texts by name (texts.json; each player keeps its own Texts made from them)
   */
  constructor ({ scripts, fonts, ship, tables, frames = [], typing = null, alert = null, deckPalettes = [], overlays = { runs: {} }, texts = null }) {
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
   * @param {function} text (file) => its text
   */
  static read (text) {
    const json = (file) => JSON.parse(text(file))
    return new GameData({ scripts: json('scripts.json'), fonts: json('fonts.json'), ship: json('ship.json'), tables: json('tables.json'), frames: json('frames.json'), typing: json('typing.json'), alert: json('alert.json'), deckPalettes: json('deck-palettes.json'), overlays: json('overlays.json'), texts: json('texts.json') })
  }
}
