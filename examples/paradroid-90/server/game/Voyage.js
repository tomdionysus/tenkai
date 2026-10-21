// Paradroid 90's game as the server runs it: one ship, all its decks live, and the players aboard it (see Voyager),
// each with its own screens from the title through Get Ready, the decks, every screen between and the end. The game
// is stepped a tick at a time with each player's stick and fire: every player's flow, then the ship's pass (while
// anyone is aboard, unless all of them have paused). What the clients show is the state they are sent, and what the
// first player could see is its witness (the play checks compare it with the original's). Each player is sent its
// own scene.

import { GameState } from '../../common/GameState.js'
import { Random } from '../../common/Random.js'
import { DeckListings } from '../../common/DeckListings.js'
import { Dice } from './Dice.js'
import { Things } from './Things.js'
import { Ship } from './Ship.js'
import { Deck } from './Deck.js'
import { RobotMaker } from './RobotMaker.js'
import { Robot } from './Robot.js'
import { Geometry } from '../../common/Geometry.js'
import { Contacts } from './Contacts.js'
import { FurnitureMaker } from './FurnitureMaker.js'
import { FurnitureGroups } from './FurnitureGroups.js'
import { Texts } from '../../common/Texts.js'
import { TextReader } from '../../common/TextReader.js'
import { TextCursor } from '../../common/TextCursor.js'
import { Typing } from './Typing.js'
import { Voyager } from './Voyager.js'
import { ShipColours } from '../../common/ShipColours.js'

const DECK_NUMBER = 0xf // sixteen decks
const BODIES = 0x18 // a contact kind's bodies: a robot's, the droid's
const ROBOT_BODY = 0x08
const SCORE_STEP = 10 // the score counts up ten a pass
const OWN_DICE_TURN = 7 // a deck's own dice: the game's first generator's table turned by this much a deck
// The decks' typing is set as the original's one text cursor is through play: in the font, spacing and leading the
// title leaves set (nothing printed on a deck sets its own)
const DECK_TEXT = { font: 'MODA', spacing: 2, leading: 2 }

export class Voyage extends GameState {
  /**
   * @param {object} options
   * @param {object} options.state where the game stands at the start of its title (data/start.json)
   * @param {GameData} options.data the original's data, exported
   * @param {Names} options.names the texts' places by name (the exported texts are kept by place)
   * @param {object|object[]} options.stick where each player's stick and fire come from, `read()` each time the game
   *   reads them, in place of the players' commands (optional: the play checks)
   * @param {number} options.players how many players (default 1)
   */
  constructor ({ state, data, names, stick = null, players = 1 }) {
    super({ maxPlayers: players })
    this.data = data
    this.names = names
    this.state = state
    this.sources = Array.isArray(stick) ? stick : [stick]
    /** How many players it seats. */
    this.seats = players
    this.begin()
  }

  // A game from the start state: every player at the title
  begin () {
    const state = structuredClone(this.state)
    this.random = new Random(state.random)
    this.dice = new Dice({ random: this.random, lastPick: state.scripts.lastPick })
    this.geometry = new Geometry({ sines: this.data.tables.sines })
    this.robots = new RobotMaker({ classes: this.data.tables.classes })
    this.furniture = new FurnitureMaker()
    /** The ship's palettes, from the one its decks are drawn in. */
    this.shipColours = new ShipColours(this.data.deckPalettes)
    this.ship = new Ship({ data: this.data.ship, listings: new DeckListings(this.data.ship.listings, state.listings), dice: this.dice, makeDeck: (ship, n) => this.makeDeck(ship, n) })
    // The decks' own typing (the ship cleared's message), on texts of its own
    const store = new Texts(this.data.texts)
    const reader = new TextReader()
    const text = { store, reader, cursor: new TextCursor({ texts: store, reader, fonts: this.data.fonts, inks: this.data.inks, state: Object.assign({}, state.text, DECK_TEXT) }) }
    this.deckTyping = new Typing({ typing: this.data.typing, text, things: null, tables: this.data.tables, player: null })
    this.voyagers = []
    for (let i = 0; i < this.seats; i++) this.voyagers.push(new Voyager({ voyage: this, state: i ? structuredClone(this.state) : state, source: this.sources[i] || null }))
  }

  /** The first player's side (the one the checks follow). */
  get first () { return this.voyagers[0] }
  get mode () { return this.first.mode }
  get flow () { return this.first.flow }

  // One of the ship's decks, made with its own things, contacts, furniture groups and dice
  makeDeck (ship, number) {
    const state = this.state
    const record = ship.deck(number)
    const contacts = new Contacts({ boxes: this.data.tables.boxes, geometry: this.geometry })
    const random = new Random(Voyage.turned(state.random, (number + 1) * OWN_DICE_TURN))
    return new Deck({
      number,
      ship,
      map: this.data.ship.maps.of(ship.record.streams[number]),
      waypoints: this.data.ship.waypoints.of(record.waypoints),
      things: new Things(contacts, this.data.tables.animations),
      contacts,
      dice: new Dice({ random, lastPick: 0 }),
      geometry: this.geometry,
      robots: this.robots,
      furniture: this.furniture,
      groups: new FurnitureGroups({ furniture: structuredClone(state.furniture), overlays: structuredClone(state.deck.overlays), places: this.data.tables.overlayPlaces, runs: this.data.pictureRuns }),
      classes: this.data.tables.classes,
      weapons: this.data.tables.weapons,
      alert: { pulses: this.data.alert.pulses, animations: this.data.tables.animations },
      typing: this.deckTyping
    })
  }

  // A generator's state with its table turned (another sequence, drawn from nothing)
  static turned (random, by) {
    const table = random.table.slice(by).concat(random.table.slice(0, by))
    return Object.assign(structuredClone(random), { table })
  }

  /**
   * A player entering a deck: on the ship's first entry, a start point at random and the ship begun (every deck
   * made); a later player boarding a live ship starts at a start point too. Its view of the deck placed.
   */
  enter (voyager) {
    const p = voyager.player
    if (p.deckChange === 0) {
      const start = this.ship.startPoint()
      p.deck = start.deck
      p.arriveY = start.y
      p.arriveX = start.x
      p.form = 0
      if (!this.ship.live && !this.voyagers.some((v) => v !== voyager && v.aboard)) this.ship.begin()
    }
    if (voyager.deck) voyager.deck.leave(voyager)
    const deck = this.ship.decks[p.deck & DECK_NUMBER]
    voyager.deck = deck
    deck.enter(voyager)
    return deck
  }

  /** A player's droid arriving on its deck; the ship takes its passes from the first arrival on. */
  arrive (voyager) {
    voyager.droid = voyager.deck.arrive(voyager)
    this.ship.start(voyager.clock)
  }

  /** A player's game over: off the ship; the ship stops when nobody is left aboard. */
  disembark (voyager) {
    if (voyager.deck) voyager.deck.leave(voyager)
    voyager.deck = null
    voyager.droid = null
    voyager.offShip()
    voyager.reset()
    if (!this.voyagers.some((v) => v.aboard)) this.ship.stop()
  }

  /** A player gone: off the ship, and its place back at the title for whoever joins next. */
  left (player) {
    const i = player.number - 1
    const v = this.voyagers[i]
    if (!v) return
    if (v.aboard) this.disembark(v)
    this.voyagers[i] = new Voyager({ voyage: this, state: structuredClone(this.state), source: this.sources[i] || null })
  }

  /** One tick: each player's flow stepped with its stick and fire, then the ship's pass. */
  tick (commands = []) {
    this.voyagers.forEach((v, i) => v.command(commands.find((k) => k.player === i + 1) || {}))
    for (const v of this.voyagers) v.flow.step()
    const aboard = this.voyagers.filter((v) => v.aboard)
    if (this.ship.live && !(aboard.length && aboard.every((v) => v.paused))) {
      this.ship.pass(() => this.readSticks())
      for (const v of aboard) Voyage.countScore(v.player)
    }
    this.readSticks()
    for (const v of this.voyagers) v.frame()
    this.ticks++
    // What each player hears, its own
    const events = []
    this.voyagers.forEach((v, i) => { for (const e of v.sounds.take()) events.push(Object.assign({ to: { player: i + 1 } }, e)) })
    return events
  }

  // The sticks of the players at the play loop's top read
  readSticks () {
    for (const v of this.voyagers) {
      if (!v.reading) continue
      v.reading = false
      v.stick.read()
    }
  }

  // The score counts up the points owed, ten a pass; the energy shown follows the energy
  static countScore (p) {
    const left = p.scoreToAdd
    if (left) {
      const step = left >= SCORE_STEP ? SCORE_STEP : 1
      p.scoreToAdd = left - step
      p.addScore(step)
    }
    if (p.energy !== p.shownEnergy) p.shownEnergy = p.energy
    if (p.maxEnergy !== p.shownMax) p.shownMax = p.maxEnergy
  }

  /** What the first player could see now (as tools/original/OriginalWitness reads the original). */
  witness () {
    const v = this.first
    const p = v.player
    const droid = v.droid && v.droid.present ? v.droid : null
    const thing = (t, more = {}) => Object.assign({ x: t.px, y: t.py, facing: t.facing & 0xff, hidden: t.hidden }, more)
    // A robot is a robot's body to what touches it (one exploding is a shot); none seen while the player is away at
    // a screen
    const robots = v.deck && !v.away ? v.deck.things.of(Robot).filter((r) => (r.contactKind & BODIES) === ROBOT_BODY).map((r) => thing(r, { form: r.form })).sort((a, b) => a.y - b.y || a.x - b.x || a.form - b.form) : []
    return {
      player: { score: p.score, energy: p.energy, form: p.form / Robot.CLASS_SIZE, alert: p.alert, ship: p.ship, deck: p.deck },
      droid: droid ? thing(droid) : null,
      robots
    }
  }

  /** Every player's scene (see Scene). */
  snapshot () {
    return { ticks: this.ticks, scenes: this.voyagers.map((v) => v.scene.snapshot()) }
  }

  /** A player's own scene. */
  viewOf (player, snapshot) {
    return Object.assign({ ticks: snapshot.ticks }, snapshot.scenes[player.number - 1])
  }
}
