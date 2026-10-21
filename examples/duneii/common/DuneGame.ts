// The whole game the server runs: the campaign and its players, and the battle being fought. Between battles the
// campaign is all there is (the house choice, the Mentat's briefings, the map); its members' orders go to it, and
// the briefing's Proceed builds the mission's battle, where they play the house the scenario gives a human brain.
// What each player is sent is the campaign, and the battle's state with only what their house has seen of the other
// houses' units and structures. One campaign (the original's single player, or several players of one
// house); campaigns meeting in one battle are for PvP. A single player's battle is a game of several players under
// the hood: every house no person plays gets a computer player (makeComputer), seated as a player is, seeing what a
// page of its house is sent and sending the same orders, so the game never asks who drives a house.

import { GameState } from '../../../index.ts'
import type { GameStateOptions } from '../../../index.ts'
import { Campaign } from './Campaign.ts'
import type { Battle } from './Battle.ts'
import type { ComputerPlayer } from './ComputerPlayer.ts'
import type { BattleOrder, BattleSnapshot, StructureSnapshot, UnitSnapshot, DuneCommand, DuneEvent, DunePlayer, DuneState, IniFile, Order, SaveEntry, SavedGame, Scenario, SlotOrder } from './types.ts'

/** The Options window's saved games: the server's SaveSlots. */
export interface GameSlots {
  list (): SaveEntry[]
  write (slot: number, name: string, saved: SavedGame): boolean
  read (slot: number): unknown
}

/** Where a game begins: in a battle at once, or on the map for a mission (`map`: after a win). */
export type GameStart = { house: number, mission: number, scenario: string, map?: undefined } | { house: number, mission: number, map: boolean, scenario?: undefined }

/** Who a view is for: a player, or a computer player's seat. */
export interface Seat {
  number: number
  house?: number | null
}

/** The options of a {@link DuneGame}. */
export interface DuneGameOptions {
  makeBattle: (scenarioName: string | null, mission: number) => Battle
  makeComputer?: ((seat: { number: number, house: number }) => ComputerPlayer) | null
  scenario: (scenarioName: string) => Scenario | null
  regions?: (houseLetter: string) => IniFile | null
  maxPlayers?: number
  start?: GameStart | null
  slots?: GameSlots | null
}

/**
 * Tenkai's GameState, with the game's own players, places, tick and snapshot in place of the plain ones: its
 * players carry their campaign and house, its one place is the battle, and its snapshot is the campaign's and the
 * battle's.
 */
const DuneState = GameState as unknown as new (options: GameStateOptions) => Omit<GameState, 'players' | 'places' | 'tick' | 'snapshot' | 'restore' | 'viewOf' | 'view' | 'joined' | 'left' | 'rules' | 'player' | 'join'>

export interface DuneGame {
  /** A player joins, or null when the game is full. */
  join (name: string, wish?: unknown): DunePlayer | null
  /** The player with this number, or undefined. */
  player (number: number): DunePlayer | undefined
  /** What a player is sent: their part of a fresh snapshot. */
  view (player: DunePlayer): DuneState
}

export class DuneGame extends DuneState {
  declare players: DunePlayer[]
  declare places: Battle[]
  declare slots: GameSlots | null
  declare makeBattle: (scenarioName: string | null, mission: number) => Battle
  declare makeComputer: ((seat: { number: number, house: number }) => ComputerPlayer) | null
  /** The computer's players in the battle */
  declare computers: ComputerPlayer[]
  declare campaign: Campaign
  declare battle: Battle | null

  /**
   * @param options
   * @param options.makeBattle `(scenarioName, mission) => Battle`
   * @param options.makeComputer `({ number, house }) => a computer player` (decide(view) => orders), for
   *   the houses no person plays; none, and they are left unplayed
   * @param options.scenario `(scenarioName) => scenario JSON or null`
   * @param options.regions `(houseLetter) => REGION?.INI as JSON` (the map's regions)
   * @param options.maxPlayers
   * @param options.slots The Options window's saved games (none: no saving or loading)
   * @param options.start Begin in this battle at once: `{ house, mission, scenario }` (a test, or a server
   *   started on a scenario), or on the map for a mission: `{ house, mission, map: won }`; otherwise at the house
   *   choice
   */
  constructor ({ makeBattle, makeComputer = null, scenario, regions = () => null, maxPlayers = 1, start = null, slots = null }: DuneGameOptions) {
    super({ places: [], maxPlayers })
    this.slots = slots
    this.makeBattle = makeBattle
    this.makeComputer = makeComputer
    /** The computer's players in the battle */
    this.computers = []
    this.campaign = new Campaign({ id: 1, scenario, regions })
    this.battle = null
    if (start) {
      this.campaign.house = start.house
      if (start.map !== undefined) {
        this.campaign.mission = start.mission
        this.campaign.openMap(start.map)
      } else {
        this.campaign.brief(start.mission, start.scenario)
        if (this.campaign.proceed() === 'battle') this.begin()
      }
    }
  }

  // Player numbers for the computer's seats, clear of people's (numbered from 1)
  static get COMPUTERS () { return 100 }
  // The Options window's orders the game itself does: a game saved in a slot, or one loaded (one person's game only)
  static get SLOT_ORDERS (): string[] { return ['save', 'load'] }

  /** Whether an order is one of the slots'. */
  static isSlotOrder (order: Order): order is SlotOrder {
    return DuneGame.SLOT_ORDERS.includes(order.order)
  }

  /**
   * The mission's battle built, the campaign's members put in it as its human house, and a computer player seated at
   * every house no one plays.
   */
  begin (): void {
    const battle = this.makeBattle(this.campaign.scenario, this.campaign.mission)
    this.battle = battle
    this.places = [battle]
    for (const number of this.campaign.members) this.seat(this.player(number))
    this.computers = []
    if (!this.makeComputer) return
    for (const h of battle.houses.all()) {
      if (h.player || h.brain === 'human') continue
      h.player = DuneGame.COMPUTERS + h.number
      this.computers.push(this.makeComputer({ number: h.player, house: h.number }))
    }
  }

  /** The computer players' orders, each when its turn comes, from its house's view as a page would be sent it. */
  computerOrders (): DuneCommand<BattleOrder>[] {
    const out: DuneCommand<BattleOrder>[] = []
    const battle = this.battle
    if (!battle) return out
    let snapshot: BattleSnapshot | null = null
    for (const c of this.computers) {
      if (!c.due(battle.clock.timer)) continue
      snapshot = snapshot || battle.snapshot()
      const actions = c.decide(this.viewOf({ number: c.number, house: c.house }, snapshot))
      if (actions.length) out.push({ player: c.number, actions })
    }
    return out
  }

  /** A member taking the human house in the battle (the campaign's own, or the scenario's first human house). */
  seat (player: DunePlayer | undefined): void {
    if (!player || !this.battle) return
    const humans = this.battle.houses.all().filter((h) => h.brain === 'human')
    const house = humans.find((h) => h.number === this.campaign.house) || humans[0]
    if (!house) return
    house.player = player.number
    player.house = house.number
    player.place = 0
  }

  joined (player: DunePlayer, wish: unknown): void {
    this.campaign.members.push(player.number)
    player.campaign = this.campaign.id
    player.house = this.campaign.house
    if (this.battle) this.seat(player)
  }

  left (player: DunePlayer): void {
    this.campaign.members = this.campaign.members.filter((n) => n !== player.number)
    if (!this.battle) return
    const house = this.battle.houses.ofPlayer(player.number)
    if (house) house.player = 0
    this.battle.clock.pause(player.number, null)
  }

  /** One tick: campaign orders to the campaign, the rest to the battle while it is being fought. */
  tick (commands: DuneCommand[] = []): DuneEvent[] {
    const ordered = commands.slice().sort((a, b) => a.player - b.player)
    const forBattle: DuneCommand<BattleOrder>[] = []
    for (const c of ordered) {
      const actions: BattleOrder[] = []
      for (const a of c.actions || []) {
        if (a && DuneGame.isSlotOrder(a)) {
          this.slot(a)
        } else if (a && Campaign.isOrder(a)) {
          // Restarting or leaving the campaign would end the game for everyone in it: one person's only
          if (Campaign.ALONE.includes(a.order) && this.players.length > 1) continue
          if (this.campaign.apply(a) === 'battle') this.begin()
          if (this.campaign.phase !== Campaign.BATTLE && this.battle) this.end()
        } else actions.push(a)
      }
      forBattle.push(Object.assign({}, c, { actions }))
    }
    const events: DuneEvent[] = []
    if (this.battle && this.campaign.phase === Campaign.BATTLE) {
      for (const c of this.computerOrders()) forBattle.push(c)
      for (const e of this.battle.tick(forBattle)) events.push(Object.assign({ place: 0 }, e))
    }
    this.ticks++
    this.rules(events)
    return events
  }

  /**
   * A game saved in a slot under a name, or one loaded from a slot (only when one person plays: it would end the
   * game for everyone else). Loading keeps the players, seats them at their house in the loaded battle, and counts a
   * new battle so the pages start afresh on it.
   */
  slot (order: SlotOrder): void {
    if (!this.slots) return
    if (order.order === 'save') {
      this.slots.write(order.slot, typeof order.name === 'string' ? order.name : '', this.save())
      return
    }
    if (this.players.length > 1) return
    const saved = this.slots.read(order.slot)
    if (!saved) return
    const players = this.players
    const members = this.campaign.members
    const battles = this.campaign.battles
    // The slot holds what save() wrote
    this.resume(saved as SavedGame)
    this.players = players
    this.campaign.members = members
    this.campaign.battles = Math.max(battles, this.campaign.battles) + 1
    for (const p of players) {
      p.campaign = this.campaign.id
      p.house = this.campaign.house
      if (this.battle) this.seat(p)
    }
  }

  /** The battle over and its result shown: it is put away. */
  end (): void {
    this.battle = null
    this.computers = []
    this.places = []
    for (const p of this.players) p.house = this.campaign.house
  }

  /** The battle decided for the campaign's house. */
  rules (events: DuneEvent[]): void {
    for (const e of events) if (e.name === 'won' || e.name === 'lost') this.campaign.ended(e.name)
  }

  snapshot (): DuneState {
    const out = { ticks: this.ticks, players: this.players.map((p) => Object.assign({}, p)), campaign: this.campaign.snapshot(), saves: this.slots ? this.slots.list() : [] }
    return this.battle ? Object.assign(out, this.battle.snapshot()) : out
  }

  restore (s: DuneState): void {
    this.ticks = s.ticks
    this.players = s.players.map((p) => Object.assign({}, p))
    this.campaign.restore(s.campaign)
    // A battle's snapshot whenever a battle is fought
    if (this.battle) this.battle.restore(s as BattleSnapshot)
  }

  /**
   * The game to keep across a server's restart (a newer server's code, the same game): its snapshot, and the
   * computer players' own state (what they remember of lost structures, their random numbers).
   */
  save (): SavedGame {
    return { game: this.snapshot(), computers: this.computers.map((c) => c.snapshot()) }
  }

  /**
   * A saved game taken up by a fresh one: the campaign as it was, and its battle built anew from the scenario and
   * put back as saved, with the computer players in their seats again. The people who played it are not: they
   * join again as their pages connect again, and take the human house as a joining player does.
   */
  resume (saved: SavedGame): void {
    const s = saved.game
    this.ticks = s.ticks
    this.campaign.restore(s.campaign)
    this.campaign.members = []
    this.players = []
    if (this.campaign.phase !== Campaign.BATTLE || !s.landscape) return
    this.begin()
    const battle = this.battle
    if (!battle) return
    // A battle's snapshot: the game's has one, as its landscape says
    battle.restore(s as BattleSnapshot)
    for (const h of battle.houses.all()) if (h.player && h.player < DuneGame.COMPUTERS) h.player = 0
    for (const c of saved.computers || []) {
      const mine = this.computers.find((x) => x.house === c.house)
      if (mine) mine.restore(c)
    }
  }

  /** A player's part: other houses' units and structures only where the player's house has seen. */
  viewOf (player: Seat, snapshot: DuneState): DuneState
  viewOf (player: Seat, snapshot: BattleSnapshot): BattleSnapshot
  viewOf (player: Seat, snapshot: Partial<DuneState>): Partial<DuneState> {
    if (!this.battle || !snapshot.landscape) return snapshot
    // A player in a battle has its house
    const house = player.house as number
    const land = this.battle.landscape
    const out = Object.assign({}, snapshot)
    for (const key of ['units', 'structures'] as const) {
      const all: Record<string, UnitSnapshot | StructureSnapshot> | undefined = snapshot[key]
      if (!all) continue
      const mine: Record<string, UnitSnapshot | StructureSnapshot> = {}
      for (const id of Object.keys(all)) {
        const t = all[id]
        if (t.house === house || land.hasSeen(house, t.tile)) mine[id] = t
      }
      // Of the key's own kind, as taken from it
      out[key] = mine as Record<string, UnitSnapshot> & Record<string, StructureSnapshot>
    }
    // What lies on the ground (tracks, remains) where the house has seen, as the original sets overlays only there
    const overlays: Record<string, number> = {}
    for (const t of Object.keys(snapshot.landscape.overlays || {})) if (land.hasSeen(house, Number(t))) overlays[t] = snapshot.landscape.overlays[t]
    out.landscape = { ground: snapshot.landscape.ground, kinds: snapshot.landscape.kinds, owners: snapshot.landscape.owners, seen: { [house]: snapshot.landscape.seen[house] || [] }, overlays }
    return out
  }
}
