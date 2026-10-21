// Runs the remake's game headless for a number of days with simple scripted players, many times with different
// seeds and races (a directed monte carlo): each player reads every message, puts up a colony's worth of buildings and
// sets the funds, orders some ships and missiles; the run reports how each game went (days, money, colonies, the
// aliens' colonies, ships, events) and any error, so a crash or a stall shows at once.
//
// With several seats (SEATS=n, a belt for n players) the first sets the belt up and the others join it under way, one
// a day; the last to join leaves for a tenth of the days and comes back under its name. Each corporation is reported
// on its own line after the belt's.
//
//   node tools/checks/run-game.mjs [runs 6] [days 300] [race 0 = each in turn]
//   SEATS=3 node tools/checks/run-game.mjs 6 300
import fs from 'fs'
import { GameData } from '../../remake/src/GameData.js'
import { K240Game } from '../../remake/game/K240Game.js'

const runs = Number(process.argv[2] || 6)
const first = Number(process.env.FIRST || 0)
const days = Number(process.argv[3] || 300)
const only = Number(process.argv[4] || 0)
const seats = Math.max(1, Number(process.env.SEATS || 1))
const data = GameData.read((f) => fs.readFileSync(new URL('../../remake/data/' + f, import.meta.url), 'utf8'))

const PLAN = ['LIVING QUARTERS', 'SOLAR PANEL', 'SOLAR PANEL', 'LIFE SUPPORT', 'HYDROPONICS', 'HYDRATION PLANT', 'STORAGE FACILITY', 'MINE', 'MINE', 'SOLAR GENERATOR',
  'RESIBLOCK', 'POWER STORE', 'WEAPONS FACTORY', 'MISSILE SILO', 'COMMAND CENTRE', 'CONSTRUCTION YARD', 'LASER TURRET', 'SECURITY CENTRE', 'MEDICAL CENTRE', 'SOLAR GENERATOR', 'RESIBLOCK', 'ENVIRONMENT CONTROL']

/** A scripted player: its corporation's messages read, its first colony built up by the plan, ships and missiles ordered. */
class ScriptedCorporation {
  constructor ({ game, name }) {
    this.game = game
    this.name = name
    this.player = null
    this.planned = 0
    this.told = {}
  }

  join () {
    this.player = this.game.join(this.name)
    return this.player
  }

  leave () {
    this.game.leave(this.player.number)
    this.player = null
  }

  act (action) {
    return this.player ? this.game.act(this.player, action) : []
  }

  get corporation () {
    return this.player ? this.game.corporationOf(this.player) : null
  }

  get home () {
    const c = this.corporation
    return c ? this.game.world.asteroid(c.home) : null
  }

  /** Into the belt: past the briefing, watching its first asteroid, the funds set. */
  play () {
    this.act({ type: 'play' })
    const home = this.home
    if (!home) return
    this.act({ type: 'watch', slot: home.slot })
    this.act({ type: 'fund', fund: 'CONSTRUCTION', amount: 120000 })
    this.act({ type: 'fund', fund: 'VEHICLES', amount: 40000 })
    this.act({ type: 'fund', fund: 'MISSILES', amount: 30000 })
  }

  read () {
    const c = this.corporation
    if (!c) return
    while (c.messages.length && this.game.phase === 'playing') {
      const m = c.messages[0]
      this.told[m.text] = (this.told[m.text] || 0) + 1
      this.act({ type: 'read', id: m.id })
    }
  }

  /** The day's orders. */
  day (d) {
    const w = this.game.world
    const home = this.home
    if (!home || !home.colony || home.corporation !== this.corporation.seat) return
    if (this.planned < PLAN.length && home.colony.population > 0) {
      for (let tries = 0; tries < 40; tries++) {
        const r = 6 + w.random.next(24)
        const c = 2 + w.random.next(13)
        const events = this.act({ type: 'build', slot: home.slot, name: PLAN[this.planned], row: r, column: c })
        if (events[0] && events[0].name === 'built') {
          this.planned++
          break
        }
        if (events[0] && events[0].data.text === 154) break
      }
    }
    if (d % 40 === 39) {
      const yard = home.colony.buildings.find((b) => b.type === w.catalogue.type('CONSTRUCTION YARD') && b.built)
      if (yard && !yard.job) this.act({ type: 'yard', slot: home.slot, building: yard.id, ship: 'ASSAULT FIGHTER', weapons: ['LASER'], count: 2 })
      this.act({ type: 'missile', slot: home.slot, do: 'order', missile: 0 })
    }
  }

  /** Its corporation as the run reports it. */
  report () {
    const w = this.game.world
    const c = w.corporations.list[this.game.seats.indexOf(this.name)]
    if (!c) return { name: this.name, seat: null }
    const home = w.asteroid(c.home)
    const own = home && home.corporation === c.seat
    return {
      name: this.name,
      seat: c.seat,
      out: c.out,
      money: c.money,
      colonies: w.coloniesOf(c.seat).length,
      population: own && home.colony ? home.colony.population : 0,
      buildings: own && home.colony ? home.colony.buildings.length : 0,
      ships: w.space.ships.filter((s) => s.owner === 'player' && s.corporation === c.seat).length,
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
  const players = []
  for (let i = 0; i < seats; i++) players.push(new ScriptedCorporation({ game, name: i ? 'scripted ' + (i + 1) : 'scripted' }))
  const [one] = players
  one.join()
  game.act(one.player, { type: 'scenario', scenario: race })
  game.act(one.player, { type: 'start' })
  one.play()
  const w = game.world
  const home = one.home
  const happened = {}
  let fleetsOut = 0
  let error = null
  const start = Date.now()
  const last = players[players.length - 1]
  const away = [Math.trunc(days / 3), Math.trunc(days / 3) + Math.max(1, Math.trunc(days / 10))]
  try {
    for (let d = 0; d < days && game.phase === 'playing'; d++) {
      if (process.env.TRACE) fs.writeSync(2, d + ' ')
      if (process.env.TRACE && d === Number(process.env.TRACE)) {
        for (const [name, obj] of [['belt', w.belt], ['space', w.space], ['aliens', w.aliens], ['events', w.events], ['world', w], ['fleets', w.space.fleets], ['orders', w.space.orders], ['missiles', w.space.missiles], ['surface', w.space.surface], ['combat', w.space.combat], ['behaviour', w.aliens.behaviour], ['corp', w.corporation], ['game', game], ['market', w.market], ['colonyDay', w.colonyDay], ['buildingsDay', w.buildingsDay], ['sensors', w.sensors], ['clock', w.clock]]) {
          for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(obj))) {
            const f = obj[k]
            if (typeof f !== 'function' || k === 'constructor') continue
            obj[k] = function (...a) { fs.writeSync(2, '\n' + name + '.' + k); return f.apply(this, a) }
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
        for (const e of game.tick([])) if (e.name === 'happening') happened[e.data.kind] = (happened[e.data.kind] || 0) + 1
        const attacking = w.space.fleets.of('alien').filter((f) => f.state === 'attack' && f.size).length
        if (attacking > fleetsOut) fleetsOut = attacking
      }
      for (const p of players) p.day(d)
    }
  } catch (e) {
    error = e
    failures++
  }
  const alienColonies = w.alienColonies.length
  const line = {
    race,
    seed: 1000 + run * 7919,
    phase: game.phase,
    date: w.clock.date,
    days: w.clock.days,
    money: w.corporation.money,
    colonies: w.colonies.length,
    population: home.colony ? home.colony.population : 0,
    buildings: home.colony ? home.colony.buildings.length : 0,
    aliens: alienColonies,
    alienShips: w.space.ships.filter((s) => s.owner === 'alien').length,
    playerShips: w.space.ships.filter((s) => s.owner === 'player').length,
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
