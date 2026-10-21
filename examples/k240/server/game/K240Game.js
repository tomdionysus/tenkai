// K240 as the server runs it: the setup (choosing the alien race, the scenario), the briefing (the equipment given
// and the last-minute intelligence), then the mission: a World ticked two frames a server tick. The player's orders
// come as actions and are done at once, for the player's corporation; what each player is sent is their WorldView.
//
// Each player has a seat in the belt: the first sets it up as the original does; one who joins the belt under way
// gets a new seat with a start drawn as the first's (or none, while no asteroid is free); one who leaves keeps the
// seat, idle, and takes it back by joining under the same name. With one seat the game is the original's.

import { GameState } from '../../common/GameState.js'
import { Place } from '../../common/Place.js'
import { Random } from '../../common/Random.js'
import { Catalogue } from '../../common/Catalogue.js'
import { Corporation } from './Corporation.js'
import { Corporations } from './Corporations.js'
import { World } from './World.js'
import { NewGame } from './NewGame.js'
import { Orders } from './Orders.js'
import { WorldView } from './WorldView.js'
import { Space } from './Space.js'
import { Aliens } from './Aliens.js'
import { RandomEvents } from './RandomEvents.js'

export class K240Game extends GameState {
  /**
   * @param {object} options
   * @param {object} options.data The exported tables (GameData)
   * @param {SaveSlots} options.slots The saved games (optional)
   * @param {number} options.seed The random numbers' seed
   * @param {number} options.players How many may play (default 1: the original's rules)
   */
  constructor ({ data, slots = null, seed = 1, players = 1 }) {
    const place = new Place({ name: 'belt' })
    super({ places: [place], maxPlayers: players })
    place.add({ tick: (at) => this.advance(at) })
    this.data = data
    this.slots = slots
    this.seed = seed
    /** 'setup', 'briefing', 'playing', 'won', 'lost'. */
    this.phase = 'setup'
    /** The scenario chosen (1-6). */
    this.scenario = 1
    this.world = null
    /** The players' names by seat (the first is seat 1's): a seat taken back by its name. */
    this.seats = []
    /** A resumed game's seats no player here claimed by name, for the players here to take. */
    this.unclaimed = []
    this.views = new WorldView({ game: this })
  }

  /** A server tick: 25 a second, two of the original's frames. */
  static get TICK () { return 1 / 25 }
  static get FRAMES_A_TICK () { return 2 }

  get scenarios () {
    return Object.values(this.data.scenarios).sort((a, b) => a.scenario - b.scenario)
  }

  get race () {
    return this.scenarios[this.scenario - 1]
  }

  /** A server tick of the place: the world's frames, when a mission is under way. */
  advance (place) {
    if (this.phase !== 'playing' || !this.world) return
    this.world.flashes = []
    this.world.happenings = []
    for (let i = 0; i < K240Game.FRAMES_A_TICK; i++) this.world.frame()
    for (const h of this.world.happenings) place.emit({ name: 'happening', data: h })
    if (this.world.over) this.phase = this.world.over
  }

  /** A new mission against the chosen race, its first seat the player's who started it. */
  begin (player = null) {
    const race = this.race
    const random = new Random(this.seed)
    const catalogue = new Catalogue({ rules: this.data.rules, military: this.data.military })
    catalogue.join(race.data)
    const world = new World({ data: this.data, catalogue, random, corporations: new Corporations() })
    const alienRace = this.data.aliens.races[this.data.aliens.order[race.scenario - 1]]
    world.raceNumber = race.scenario
    world.space = new Space({ world, race: alienRace })
    world.aliens = new Aliens({ world, race: alienRace, scenario: race })
    world.events = new RandomEvents({ world })
    world.corporations.first.briefing = true
    new NewGame({ world, scenario: race }).lay()
    this.world = world
    this.orders = new Orders({ world, game: this })
    this.phase = 'briefing'
    this.seats = []
    this.unclaimed = []
    if (!player) return
    this.seats[0] = player.name
    player.seat = 1
    // The others already here join the belt as it starts
    for (const p of this.players) if (p !== player) this.seat(p)
  }

  /** The corporation a player plays, or null. */
  corporationOf (player) {
    return this.world && player.seat ? this.world.corporations.seat(player.seat) : null
  }

  /** Whether a seat is held by a player here now. */
  held (seat) {
    return this.players.some((p) => p.seat === seat)
  }

  /**
   * A player into a seat of the belt: the seat kept under their name; with one player allowed, the one seat whatever
   * the name; else a new seat with its start drawn (none while no asteroid is free).
   */
  seat (player) {
    player.seat = null
    if (!this.world) return
    const named = this.seats.findIndex((name, i) => name === player.name && !this.held(i + 1))
    if (named >= 0) return this.take(player, named + 1)
    const open = (this.maxPlayers === 1 ? [1] : this.unclaimed).find((seat) => !this.held(seat))
    if (open) return this.take(player, open)
    const corporation = new Corporation()
    corporation.briefing = true
    if (new NewGame({ world: this.world, scenario: this.race }).join(corporation)) this.take(player, corporation.seat)
  }

  /** A seat taken by a player, under their name. */
  take (player, seat) {
    this.seats[seat - 1] = player.name
    player.seat = seat
  }

  joined (player) {
    player.watching = null
    player.seat = null
    if (this.world) {
      this.seat(player)
      this.world.held = false
    }
  }

  /** A player gone: the seat kept, idle; no window of theirs holds the belt's time any more. */
  left (player) {
    if (this.world) this.world.held = false
  }

  /** A player's action, done at once (answers the events it raised). */
  act (player, action) {
    if (!action || typeof action.type !== 'string') return []
    switch (action.type) {
      case 'scenario':
        if (this.phase === 'setup' && Number.isInteger(action.scenario)) this.scenario = Math.max(1, Math.min(6, action.scenario))
        break
      case 'start':
        if (this.phase === 'setup') this.begin(player)
        break
      case 'play': {
        const c = this.corporationOf(player)
        if (c) c.briefing = false
        if (this.phase === 'briefing') this.phase = 'playing'
        break
      }
      case 'quit':
        // With several seats a player out of the belt goes on watching it; the belt ends for all when it is over
        if (this.world && this.world.corporations.several && !this.world.over) {
          player.outro = true
          break
        }
        this.phase = 'setup'
        this.world = null
        for (const p of this.players) p.seat = null
        break
      case 'save':
        if (this.world && this.slots) this.slots.write(action.slot, String(action.name || ''), this.save())
        break
      case 'saves':
        // The saved games' screen open or closed: its slots' names in the player's view while it is
        player.saves = !!action.on
        break
      case 'load':
        if (this.slots) {
          const saved = this.slots.read(action.slot)
          if (saved) this.resume(saved)
        }
        break
      default:
        if (this.world && (this.phaseOf(player) === 'playing' || action.type === 'read' || action.type === 'watch')) return this.orders.act(action, player) || []
    }
    return []
  }

  /**
   * The game's phase as a player sees it: the setup; their seat's briefing; their corporation out of the belt (until
   * the outro is passed, then they watch); the belt's phase; 'full' when no seat could be had.
   */
  phaseOf (player) {
    if (!this.world || this.phase === 'setup') return this.phase
    const c = this.corporationOf(player)
    if (!c) return 'full'
    if (c.briefing) return 'briefing'
    if (c.out) return player.outro && !this.world.over ? this.phase : c.out
    return this.phase
  }

  viewOf (player) {
    return this.views.of(player)
  }

  snapshot () {
    return { ticks: this.ticks }
  }

  /** The whole game as plain data, to save. */
  save () {
    return { phase: this.phase, scenario: this.scenario, seed: this.seed, seats: this.seats.slice(), world: this.world ? this.world.save() : null }
  }

  /** A saved game taken up: its seats taken back by name by the players here, the others' seats theirs to take. */
  resume (saved) {
    this.scenario = saved.scenario
    this.seed = saved.seed
    this.world = null
    this.seats = []
    this.unclaimed = []
    for (const p of this.players) p.seat = null
    if (saved.world) {
      this.begin()
      this.world.load(saved.world)
      this.seats = (saved.seats || []).slice()
      this.seats.length = this.world.corporations.count
      this.unclaimed = this.world.corporations.list.map((c) => c.seat).filter((seat) => !this.players.some((p) => p.name === this.seats[seat - 1]))
    }
    this.phase = saved.phase
    for (const p of this.players) this.seat(p)
  }
}
