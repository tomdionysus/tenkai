// K240 as the server runs it: the setup (choosing the alien race, the scenario), the briefing (the equipment given
// and the last-minute intelligence), then the mission: a World ticked two frames a server tick. The player's orders
// come as actions and are done at once, for the player's corporation; what each player is sent is their WorldView.
//
// Each player has a seat in the belt: the first sets it up as the original does; one who joins the belt under way
// gets a new seat with a start drawn as the first's (or none, while no asteroid is free); one who leaves keeps the
// seat, idle, and takes it back by joining under the same name. With one seat the game is the original's.

import { GameState } from '../../../../index.ts'
import { Place } from '../../../../index.ts'
import type { GameSnapshot } from '../../../../index.ts'
import { Random } from '../../common/Random.ts'
import { Catalogue } from '../../common/Catalogue.ts'
import { Corporation } from './Corporation.ts'
import { Corporations } from './Corporations.ts'
import { World } from './World.ts'
import { NewGame } from './NewGame.ts'
import { Orders } from './Orders.ts'
import { WorldView } from './WorldView.ts'
import { Space } from './Space.ts'
import { Aliens } from './Aliens.ts'
import { RandomEvents } from './RandomEvents.ts'
import type { Fields, GameEvent, Player, SaveSlots } from '../../../../server.ts'
import type { GameTables, K240View, Order, Phase, ScenarioData } from '../../common/types.ts'
import type { WorldSave } from './World.ts'

/** A player of K240: their seat in the belt, the asteroid they watch, past their outro, the saves' screen open. */
export interface K240Player extends Player {
  seat: number | null
  watching?: number | null
  outro?: boolean
  saves?: boolean
}

/** Where the games are saved by slot: Tenkai's SaveSlots, or anything with its surface. */
export type GameSlots = Pick<SaveSlots, 'list' | 'write' | 'read'>

/** The game's own phase (a player's may also be 'full'). */
export type GamePhase = Exclude<Phase, 'full'>

/** The options of a {@link K240Game}. */
export interface K240GameOptions {
  data: GameTables
  slots?: GameSlots | null
  seed?: number | number[]
  players?: number
}

/** A whole game as plain data. */
export interface K240Save {
  phase: GamePhase
  scenario: number
  seed: number | number[]
  seats: string[]
  world: WorldSave | null
}

export class K240Game extends GameState {
  declare players: K240Player[]
  declare data: GameTables
  declare slots: GameSlots | null
  declare seed: number | number[]
  /** 'setup', 'briefing', 'playing', 'won', 'lost'. */
  declare phase: GamePhase
  /** The scenario chosen (1-6). */
  declare scenario: number
  declare world: World | null
  /** The players' names by seat (the first is seat 1's): a seat taken back by its name. */
  declare seats: string[]
  /** A resumed game's seats no player here claimed by name, for the players here to take. */
  declare unclaimed: number[]
  declare views: WorldView
  /** The orders done on the world, made with each mission. */
  declare orders?: Orders

  /**
   * @param options
   * @param options.data The exported tables (GameData)
   * @param options.slots The saved games (optional)
   * @param options.seed The random numbers' seed
   * @param options.players How many may play (default 1: the original's rules)
   */
  constructor ({ data, slots = null, seed = 1, players = 1 }: K240GameOptions) {
    const place = new Place({ name: 'belt' })
    super({ places: [place], maxPlayers: players })
    place.add({ tick: (at: Place) => this.advance(at) })
    this.data = data
    this.slots = slots
    this.seed = seed
    this.phase = 'setup'
    this.scenario = 1
    this.world = null
    this.seats = []
    this.unclaimed = []
    this.views = new WorldView({ game: this })
  }

  /** A server tick: 25 a second, two of the original's frames. */
  static get TICK (): number { return 1 / 25 }
  static get FRAMES_A_TICK (): number { return 2 }

  get scenarios (): ScenarioData[] {
    return Object.values(this.data.scenarios).sort((a, b) => a.scenario - b.scenario)
  }

  get race (): ScenarioData {
    return this.scenarios[this.scenario - 1]
  }

  /** A server tick of the place: the world's frames, when a mission is under way. */
  advance (place: Place): void {
    if (this.phase !== 'playing' || !this.world) return
    this.world.flashes = []
    this.world.happenings = []
    for (let i = 0; i < K240Game.FRAMES_A_TICK; i++) this.world.frame()
    for (const h of this.world.happenings) place.emit({ name: 'happening', data: h })
    if (this.world.over) this.phase = this.world.over
  }

  /** A new mission against the chosen race, its first seat the player's who started it. */
  begin (player: K240Player | null = null): void {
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
    world.corporations.first!.briefing = true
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
  corporationOf (player: K240Player): Corporation | null {
    return this.world && player.seat ? this.world.corporations.seat(player.seat) : null
  }

  /** Whether a seat is held by a player here now. */
  held (seat: number): boolean {
    return this.players.some((p) => p.seat === seat)
  }

  /**
   * A player into a seat of the belt: the seat kept under their name; with one player allowed, the one seat whatever
   * the name; else a new seat with its start drawn (none while no asteroid is free).
   */
  seat (player: K240Player): void {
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
  take (player: K240Player, seat: number): void {
    this.seats[seat - 1] = player.name
    player.seat = seat
  }

  /** A player joins (GameState's), their seat given by `joined`. */
  join (name: string, wish?: unknown): K240Player | null {
    // `joined` has given the new player their seat and what they watch
    return super.join(name, wish) as K240Player | null
  }

  joined (player: K240Player): void {
    player.watching = null
    player.seat = null
    if (this.world) {
      this.seat(player)
      this.world.held = false
    }
  }

  /** A player gone: the seat kept, idle; no window of theirs holds the belt's time any more. */
  left (player: K240Player): void {
    if (this.world) this.world.held = false
  }

  /** A player's action, done at once (answers the events it raised). */
  act (player: K240Player, fields: Fields): GameEvent[] {
    if (!fields || typeof fields.type !== 'string') return []
    // An order as the page sends it: each case checks the fields it uses as it needs to
    const action = fields as Order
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
          if (saved) this.resume(saved as K240Save)
        }
        break
      default:
        if (this.world && (this.phaseOf(player) === 'playing' || action.type === 'read' || action.type === 'watch')) return this.orders!.act(action, player) || []
    }
    return []
  }

  /**
   * The game's phase as a player sees it: the setup; their seat's briefing; their corporation out of the belt (until
   * the outro is passed, then they watch); the belt's phase; 'full' when no seat could be had.
   */
  phaseOf (player: K240Player): Phase {
    if (!this.world || this.phase === 'setup') return this.phase
    const c = this.corporationOf(player)
    if (!c) return 'full'
    if (c.briefing) return 'briefing'
    if (c.out) return player.outro && !this.world.over ? this.phase : c.out
    return this.phase
  }

  viewOf (player: K240Player): K240View {
    return this.views.of(player)
  }

  /**
   * What the server takes once a tick to share among the players' views: only the tick count, since each view is
   * made from the game itself (viewOf), not from a snapshot. The game is saved with save().
   */
  snapshot (): GameSnapshot {
    return { ticks: this.ticks, players: [], places: [] }
  }

  /** The whole game as plain data, to save. */
  save (): K240Save {
    return { phase: this.phase, scenario: this.scenario, seed: this.seed, seats: this.seats.slice(), world: this.world ? this.world.save() : null }
  }

  /** A saved game taken up: its seats taken back by name by the players here, the others' seats theirs to take. */
  resume (saved: K240Save): void {
    this.scenario = saved.scenario
    this.seed = saved.seed
    this.world = null
    this.seats = []
    this.unclaimed = []
    for (const p of this.players) p.seat = null
    if (saved.world) {
      this.begin()
      // The mission's world, made by begin
      const world = this.world as World | null
      if (!world) return
      world.load(saved.world)
      this.seats = (saved.seats || []).slice()
      this.seats.length = world.corporations.count
      this.unclaimed = world.corporations.list.map((c) => c.seat).filter((seat) => !this.players.some((p) => p.name === this.seats[seat - 1]))
    }
    this.phase = saved.phase
    for (const p of this.players) this.seat(p)
  }
}
