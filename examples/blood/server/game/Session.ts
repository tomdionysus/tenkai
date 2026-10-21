// The game as the server kit runs it (a Tenkai GameState): the level's Game, its players by number, what each is
// sent, the next level when one ends. A player's input is latched as it arrives (`input`): a press between two
// ticks counts on the next, and the client's input number is acknowledged in its view (`ack`).
import { GameState } from '../../../../server.ts'
import { Resources } from './Level.ts'
import Game, { TICK_RATE } from './Game.ts'
import { Snapshots } from '../net/snapshot.ts'
import type { Command, Fields, GameStateOptions, Logger, Place, Player as Joined } from '../../../../server.ts'
import type Player from './Player.ts'
import type { BloodAction, BloodEvent, BloodInput, PlayerView, WorldState } from '../../common/types.ts'

/** The options of a {@link Session} */
export interface SessionOptions {
  /** The first level (default e1m1) */
  map?: string
  /** 0 single, 1 coop, 2 bloodbath (default 1) */
  mode?: number
  /** 0 to 4 (default 2) */
  difficulty?: number
  /** Whether the level's monsters are in it (default: not in bloodbath) */
  monsters?: boolean
  /** Whether `act` takes the testing actions (warp, give, god) */
  cheats?: boolean
  /** Default 8 */
  maxPlayers?: number
  log?: Logger | null
}

/**
 * The kit's GameState as the session builds on it: its players, their numbers and the view. The session's own
 * snapshot (the world), events (sounds and messages) and tick count are Blood's, where GameState's are the kit's
 * GameSnapshot, GameEvent and ticks field
 */
interface SessionBase {
  places: Place[]
  maxPlayers: number
  players: Joined[]
  player (number: number): Joined | undefined
  view (player: Joined): unknown
}
const SessionBase: new (options: GameStateOptions) => SessionBase = GameState

export default class Session extends SessionBase {
  declare res: Resources
  declare options: { gameType: number, difficulty: number, monsters: boolean }
  declare cheats: boolean
  declare log: Logger | null
  declare game: Game
  declare snaps: Snapshots

  constructor ({ map = 'e1m1', mode = 1, difficulty = 2, monsters, cheats = false, maxPlayers = 8, log = null }: SessionOptions = {}) {
    super({ maxPlayers })
    this.res = new Resources()
    this.options = { gameType: mode, difficulty, monsters: monsters === undefined ? mode !== 2 : monsters }
    this.cheats = cheats
    this.log = log
    this.newGame(map)
  }

  /** The tick count the clients see: the level's frame */
  get ticks (): number { return this.game ? this.game.frame : 0 }
  set ticks (v: number) {}

  /** A level started, the players carried into it with what they hold (the weapons and ammo; the keys stay behind) */
  newGame (map: string): void {
    const old: Game | undefined = this.game
    this.game = new Game(this.res, { map, gameType: this.options.gameType, difficulty: this.options.difficulty, monsters: this.options.monsters })
    this.snaps = new Snapshots(this.game)
    for (const record of this.players) {
      const was = old ? old.players[record.number] : null
      const p = this.game.addPlayer(record.number)
      p.name = record.name
      if (!was) continue
      Object.assign(p, { frags: was.frags, deaths: was.deaths, ammo: was.ammo, weapons: was.weapons, armor: was.armor, pack: was.pack })
      if (was.health > 0) p.health = was.health
    }
    if (this.log) this.log.info('level ' + map + ' "' + (this.game.level.info.title || '') + '"')
  }

  /** The level's player of a record, or null */
  bodyOf (player: Joined | null | undefined): Player | null {
    return player && this.game.players[player.number] || null
  }

  join (name: string, wish?: unknown): Joined | null {
    if (this.players.length >= this.maxPlayers) return null
    let number = 0
    while (this.players.some((p) => p.number === number)) number++
    const record = { number, name: String(name || 'Caleb').slice(0, 16), place: 0 }
    this.players.push(record)
    this.game.addPlayer(number).name = record.name
    this.game.message(null, record.name + ' has joined')
    return record
  }

  leave (number: number): void {
    const i = this.players.findIndex((p) => p.number === number)
    if (i < 0) return
    this.players.splice(i, 1)
    this.game.removePlayer(number)
  }

  /**
   * A client's input as it arrives, kept to what the game reads, in its ranges: held until the next, with its
   * presses latched so a tap between two ticks counts, and its number acknowledged
   */
  input (player: Joined | undefined, fields: Fields): void {
    const p = this.bodyOf(player)
    if (!p) return
    const input = Session.sanitize(fields)
    p.latched = p.latched || { buttons: 0, keys: 0, use: 0, newWeapon: 0 }
    p.latched.buttons |= input.buttons
    p.latched.keys |= input.keys
    p.latched.use |= input.use
    if (input.newWeapon) p.latched.newWeapon = input.newWeapon
    p.held = input
    p.inputSeq = Math.trunc(Number(fields && fields.seq) || 0)
  }

  static sanitize (i: Fields = {}): BloodInput {
    const n = (v: unknown, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Math.trunc(Number(v) || 0)))
    return {
      run: i.run ? 1 : 0, forward: n(i.forward, -2048, 2048), strafe: n(i.strafe, -2048, 2048), turn: n(i.turn, -1024, 1024),
      ang: i.ang === undefined ? undefined : n(i.ang, 0, 2047), horiz: i.horiz === undefined ? undefined : n(i.horiz, 0, 200),
      buttons: n(i.buttons, 0, 0xffff), keys: n(i.keys, 0, 0xffff), use: n(i.use, 0, 0xff), newWeapon: n(i.newWeapon, 0, 13), mlook: 0
    }
  }

  /** One tick of the level, once it has a player (a level starts when the first player enters it); its events */
  tick (commands: Command[] = []): BloodEvent[] {
    if (!this.players.length) return []
    for (const c of commands) this.input(this.player(c.player), c)
    const game = this.game
    game.tick()
    const events = game.events
    // The end of a level: its tally held for five seconds, then the next level (or the first again)
    if (game.ended && game.frame - game.ended.frame > 5 * TICK_RATE) this.newGame(game.nextMap() || 'e1m1')
    return events
  }

  /** An event is for everyone (no player, or -1) or for one player */
  isFor (event: BloodEvent, player: Joined): boolean {
    return event.player === undefined || event.player === -1 || event.player === player.number
  }

  snapshot (): WorldState { return this.snaps.world() }

  viewOf (player: Joined, snapshot: WorldState): PlayerView { return this.snaps.forPlayer(snapshot, this.bodyOf(player)) }

  /** The testing actions (with `cheats`): warp somewhere, be given everything, god mode */
  act (player: Joined, a: BloodAction): BloodEvent[] {
    const p = this.bodyOf(player)
    if (!this.cheats || !p) return []
    const game = this.game, sp = p.sprite
    if (a.warp) {
      const sect = game.level.engine.updatesector(a.warp.x, a.warp.y, sp.sectnum)
      if (sect >= 0) {
        sp.x = a.warp.x; sp.y = a.warp.y; sp.sectnum = sect; sp.xvel = sp.yvel = sp.zvel = 0
        sp.z = game.level.engine.getflorzofslope(sect, sp.x, sp.y) - (game.level.extents(sp).bottom - sp.z)
        if (a.warp.ang !== undefined) p.ang = sp.ang = a.warp.ang
        p.teleported(p.ang)
        game.level.touched()
      }
    }
    if (a.give) { for (let w = 1; w <= 7; w++) p.weapons[w] = true; p.ammo = p.ammo.map((_, i) => i ? 99 : 0); p.armor = [100, 100, 100] }
    if (a.god !== undefined) p.godMode = !!a.god
    return []
  }
}
