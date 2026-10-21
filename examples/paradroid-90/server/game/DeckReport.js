// The console's deck data: the deck's map with the droid on it, and its alert level, the robots and raiders on the
// deck and the robots left on the ship written into its text; fire leaves. The map is a pixel a cell, each tile's
// colour from a table of nibbles (two tiles a byte), drawn straight onto the screen with the droid's picture on it.

const ALERT_TEXT = 6 // an alert level's word, its letters
const LEAD = 1 // the character a number's leading noughts are written as
const MAP_ROWS = 0xc4
const MAP_COLUMNS = 40
const MAP_X = 8
const MAP_Y = 8
const DROID = 0x50

export class DeckReport {
  /**
   * @param {object} options
   * @param {Flow} options.flow
   * @param {Stick} options.stick
   * @param {Things} options.things
   * @param {Typing} options.typing
   * @param {Ship} options.ship
   * @param {Player} options.player
   * @param {object} options.texts the texts printed and written into: { store (the Texts), numbers }
   * @param {GameTables} options.tables the map's colours
   */
  constructor ({ flow, stick, things, typing, ship, player, texts, tables }) {
    this.mapColours = tables.table('mapColours')
    this.flow = flow
    this.stick = stick
    this.things = things
    this.typing = typing
    this.ship = ship
    this.player = player
    this.texts = texts
  }

  * show () {
    const flow = this.flow
    const t = this.texts
    flow.voyage.screen('deckReport')
    this.map()
    yield * flow.cycle()
    const alert = (this.player.alert >> 6) * ALERT_TEXT
    for (let i = 0; i < ALERT_TEXT; i++) t.store.setCode('alertText', i, t.store.code('alertTexts', alert + i))
    t.numbers.write(this.ship.robots[this.player.deck], LEAD, 'textRobotsHere')
    t.numbers.write(this.ship.decks[this.player.deck].raiders, LEAD, 'textRaidersHere')
    t.numbers.write(this.ship.robotsLeft, LEAD, 'textRobotsLeft')
    this.typing.type('deckReport')
    do yield * flow.cycle()
    while (!this.stick.pressed)
    this.things.clear()
  }

  // The deck's map, from its third row (the last rows run past the map's end, as the original's do: blank), and the
  // droid on it
  map () {
    const v = this.flow.voyage
    const tiles = v.deck.map.tiles
    let cell = MAP_COLUMNS * 2
    let hex = ''
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLUMNS; c++, cell++) {
        const tile = tiles[cell] || 0
        const b = this.mapColours.entry(tile >>> 6)
        hex += ((tile >> 5) & 1 ? b & 0xf : b >> 4).toString(16)
      }
    }
    v.display.pixels({ x: MAP_X, y: MAP_Y, width: MAP_COLUMNS, height: MAP_ROWS, hex })
    v.display.stamp(DROID, v.droid.px >>> 3, v.droid.py >>> 3)
  }
}
