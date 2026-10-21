// Runs the remake's game headless for a number of days with simple scripted players, many times with different
// seeds and races (a directed monte carlo): each player reads every message, puts up a colony's worth of buildings and
// sets the funds, orders some ships and missiles; the run reports how each game went (days, money, colonies, the
// aliens' colonies, ships, events) and any error, so a crash or a stall shows at once.
//
// With several seats (SEATS=n, a belt for n players) the first sets the belt up and the others join it under way, one
// a day; the last to join leaves for a tenth of the days and comes back under its name. Each corporation is reported
// on its own line after the belt's.
//
//   npx tsx tools/checks/run-game.ts [runs 6] [days 300] [race 0 = each in turn]
//   SEATS=3 npx tsx tools/checks/run-game.ts 6 300
import fs from 'fs'
import { GameData } from '../../common/GameData.ts'
import { K240Game } from '../../server/game/K240Game.ts'
import type { K240Player } from '../../server/game/K240Game.ts'
import type { Asteroid } from '../../server/game/Asteroid.ts'
import type { Corporation } from '../../server/game/Corporation.ts'
import type { World } from '../../server/game/World.ts'
import type { GameEvent } from '../../../../server.ts'
import type { Happening, Order } from '../../common/types.ts'

const runs = Number(process.argv[2] || 6)
const first = Number(process.env.FIRST || 0)
const days = Number(process.argv[3] || 300)
const only = Number(process.argv[4] || 0)
const seats = Math.max(1, Number(process.env.SEATS || 1))
const data = GameData.read((f) => fs.readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'))

const PLAN = ['LIVING QUARTERS', 'SOLAR PANEL', 'SOLAR PANEL', 'LIFE SUPPORT', 'HYDROPONICS', 'HYDRATION PLANT', 'STORAGE FACILITY', 'MINE', 'MINE', 'SOLAR GENERATOR',
  'RESIBLOCK', 'POWER STORE', 'WEAPONS FACTORY', 'MISSILE SILO', 'COMMAND CENTRE', 'CONSTRUCTION YARD', 'LASER TURRET', 'SECURITY CENTRE', 'MEDICAL CENTRE', 'SOLAR GENERATOR', 'RESIBLOCK', 'ENVIRONMENT CONTROL']

/** The text number an event carries (a refusal's), if any. */
const textOf = (e: GameEvent): unknown => (typeof e.data === 'object' && e.data !== null && 'text' in e.data ? e.data.text : undefined)

/** The world of a game under way. */
const worldOf = (game: K240Game): World => {
  if (!game.world) throw new Error('no world')
  return game.world
}

/** A corporation of the run as it is reported. */
interface CorporationReport {
  name: string
  seat: number | null
  out?: string | null
  money?: number
  colonies?: number
  population?: number
  buildings?: number
  ships?: number
  known?: number
  knownToAliens?: number
  texts?: string
}

/** A scripted player: its corporation's messages read, its first colony built up by the plan, ships and missiles ordered. */
class ScriptedCorporation {
  declare game: K240Game
  declare name: string
  declare player: K240Player | null
  declare planned: number
  declare told: Record<number, number>

  constructor ({ game, name }: { game: K240Game, name: string }) {
    this.game = game
    this.name = name
    this.player = null
    this.planned = 0
    this.told = {}
  }

  join (): K240Player | null {
    this.player = this.game.join(this.name)
    return this.player
  }

  leave (): void {
    if (this.player) this.game.leave(this.player.number)
    this.player = null
  }

  act (action: Order): GameEvent[] {
    return this.player ? this.game.act(this.player, action) : []
  }

  get corporation (): Corporation | null {
    return this.player ? this.game.corporationOf(this.player) : null
  }

  get home (): Asteroid | null {
    const c = this.corporation
    return c ? worldOf(this.game).asteroid(c.home) : null
  }

  /** Into the belt: past the briefing, watching its first asteroid, the funds set. */
  play (): void {
    this.act({ type: 'play' })
    const home = this.home
    if (!home) return
    this.act({ type: 'watch', slot: home.slot })
    this.act({ type: 'fund', fund: 'CONSTRUCTION', amount: 120000 })
    this.act({ type: 'fund', fund: 'VEHICLES', amount: 40000 })
    this.act({ type: 'fund', fund: 'MISSILES', amount: 30000 })
  }

  read (): void {
    const c = this.corporation
    if (!c) return
    while (c.messages.length && this.game.phase === 'playing') {
      const m = c.messages[0]
      this.told[m.text] = (this.told[m.text] || 0) + 1
      this.act({ type: 'read', id: m.id })
    }
  }

  /** The day's orders. */
  day (d: number): void {
    const w = worldOf(this.game)
    const home = this.home
    const corporation = this.corporation
    if (!home || !home.colony || !corporation || home.corporation !== corporation.seat) return
    if (this.planned < PLAN.length && home.colony.population > 0) {
      for (let tries = 0; tries < 40; tries++) {
        const r = 6 + w.random.next(24)
        const c = 2 + w.random.next(13)
        const events = this.act({ type: 'build', slot: home.slot, name: PLAN[this.planned], row: r, column: c })
        if (events[0] && events[0].name === 'built') {
          this.planned++
          break
        }
        if (events[0] && textOf(events[0]) === 154) break
      }
    }
    if (d % 40 === 39) {
      const yard = home.colony.buildings.find((b) => b.type === w.catalogue.type('CONSTRUCTION YARD') && b.built)
      if (yard && !yard.job) this.act({ type: 'yard', slot: home.slot, building: yard.id, ship: 'ASSAULT FIGHTER', weapons: ['LASER'], count: 2 })
      this.act({ type: 'missile', slot: home.slot, do: 'order', missile: 0 })
    }
  }

  /** Its corporation as the run reports it. */
  report (): CorporationReport {
    const w = worldOf(this.game)
    const c = w.corporations.list[this.game.seats.indexOf(this.name)]
    if (!c) return { name: this.name, seat: null }
    const home = w.asteroid(c.home)
    const own = home && home.corporation === c.seat
    const space = w.space
    return {
      name: this.name,
      seat: c.seat,
      out: c.out,
      money: c.money,
      colonies: w.coloniesOf(c.seat).length,
      population: own && home.colony ? home.colony.population : 0,
      buildings: own && home.colony ? home.colony.buildings.length : 0,
      ships: space ? space.ships.filter((s) => s.owner === 'player' && s.corporation === c.seat).length : 0,
      known: w.belt.asteroids.filter((a) => a.knownBy(c.seat)).length,
      knownToAliens: w.belt.asteroids.filter((a) => a.corporation === c.seat && a.knownToAliens).length,
      texts: Object.entries(this.told).map(([t, n]) => t + 'x' + n).join(' ')
    }
  }
}

let failures = 0
for (let run = first; run < first + runs; run++) {
  const race = only || (run % 6) + 1
  const game = new K240Game({ data, seed: 1000 + run * 7919, players: seats })
  const players: ScriptedCorporation[] = []
  for (let i = 0; i < seats; i++) players.push(new ScriptedCorporation({ game, name: i ? 'scripted ' + (i + 1) : 'scripted' }))
  const [one] = players
  const first = one.join()
  if (!first) throw new Error('no seat')
  game.act(first, { type: 'scenario', scenario: race })
  game.act(first, { type: 'start' })
  one.play()
  const w = worldOf(game)
  const home = one.home
  const space = w.space
  const aliens = w.aliens
  const corporation = w.corporation
  if (!home || !space || !aliens || !corporation) throw new Error('no mission')
  const happened: Record<string, number> = {}
  let fleetsOut = 0
  let error: Error | null = null
  const start = Date.now()
  const last = players[players.length - 1]
  const away = [Math.trunc(days / 3), Math.trunc(days / 3) + Math.max(1, Math.trunc(days / 10))]
  try {
    for (let d = 0; d < days && game.phase === 'playing'; d++) {
      if (process.env.TRACE) fs.writeSync(2, d + ' ')
      if (process.env.TRACE && d === Number(process.env.TRACE)) {
        const traced: [string, object | null][] = [['belt', w.belt], ['space', space], ['aliens', aliens], ['events', w.events], ['world', w], ['fleets', space.fleets], ['orders', space.orders], ['missiles', space.missiles], ['surface', space.surface], ['combat', space.combat], ['behaviour', aliens.behaviour], ['corp', corporation], ['game', game], ['market', w.market], ['colonyDay', w.colonyDay], ['buildingsDay', w.buildingsDay], ['sensors', w.sensors], ['clock', w.clock]]
        for (const [name, part] of traced) {
          // Each method of the part's class wrapped in place, to log its calls
          const obj = part as Record<string, unknown>
          for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(obj))) {
            const f = obj[k]
            if (typeof f !== 'function' || k === 'constructor') continue
            obj[k] = function (this: unknown, ...a: unknown[]) { fs.writeSync(2, '\n' + name + '.' + k); return f.apply(this, a) }
          }
        }
      }
      // The others join the belt under way, one a day; the last leaves for a while and comes back by its name
      const joining = players.find((p) => !p.player && p !== last) || (d < away[0] && !last.player ? last : null)
      if (joining && joining.join()) joining.play()
      if (seats > 1 && d === away[0] && last.player) last.leave()
      if (seats > 1 && d === away[1] && !last.player && last.join()) last.play()
      for (let t = 0; t < 50; t++) {
        for (const p of players) p.read()
        for (const e of game.tick([])) {
          if (e.name !== 'happening') continue
          const kind = (e.data as Happening).kind
          happened[kind] = (happened[kind] || 0) + 1
        }
        const attacking = space.fleets.of('alien').filter((f) => f.state === 'attack' && f.size).length
        if (attacking > fleetsOut) fleetsOut = attacking
      }
      for (const p of players) p.day(d)
    }
  } catch (e) {
    error = e as Error
    failures++
  }
  const alienColonies = w.alienColonies.length
  const line: Record<string, unknown> = {
    race,
    seed: 1000 + run * 7919,
    phase: game.phase,
    date: w.clock.date,
    days: w.clock.days,
    money: corporation.money,
    colonies: w.colonies.length,
    population: home.colony ? home.colony.population : 0,
    buildings: home.colony ? home.colony.buildings.length : 0,
    aliens: alienColonies,
    alienShips: space.ships.filter((s) => s.owner === 'alien').length,
    playerShips: space.ships.filter((s) => s.owner === 'player').length,
    asteroids: w.belt.count,
    known: w.belt.asteroids.filter((a) => a.knownBy(1)).length,
    happened,
    alienFleetsAttacking: fleetsOut,
    alienMissiles: w.alienColonies.reduce((n, a) => n + a.colony.missiles.reduce((x, y) => x + y, 0), 0),
    texts: Object.entries(one.told).map(([t, n]) => t + 'x' + n).join(' '),
    ms: Date.now() - start
  }
  if (seats > 1) line.seats = w.corporations.count
  console.log(JSON.stringify(line))
  if (seats > 1) for (const p of players) console.log('  ' + JSON.stringify(p.report()))
  if (error) console.log(error.stack)
}
process.exit(failures ? 1 : 0)
