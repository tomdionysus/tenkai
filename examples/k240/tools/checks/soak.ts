// The server's soak check (as Wreckers' tools/checks/soak.ts): one belt for several corporations served to three
// clients over LocalSockets, as the Node server serves them over WebSockets, played for days of game time as fast as
// it runs. Each client knows only what it is sent: it reads its corporation's messages, builds up its first colony
// from what its view shows, sets its funds; the third leaves for a while and joins again under its name. Every 25
// days it prints what a tick costs (the logic, the views and deltas sent), how much is sent, the largest view and the
// heap after a collection, so growth (a leak, a view that grows, a tick that slows) shows as a trend. Exits 1 if a
// client was not seated or the belt stopped.
//
//   node --expose-gc --import tsx tools/checks/soak.ts [days 200] [seed 4242]
import { GameServer, LocalSocket } from '../../../../server.ts'
import fs from 'fs'
import { GameClient } from '../../../../index.ts'
import { GameData } from '../../common/GameData.ts'
import { K240Game } from '../../server/game/K240Game.ts'
import type { Fields } from '../../../../server.ts'
import type { K240View, Order } from '../../common/types.ts'

/** A client of the soak: Tenkai's client of the game's view and orders, and its socket (to close). */
type SoakClient = GameClient<K240View, Fields, Fields, Order> & { local: LocalSocket }

const days = Number(process.argv[2] || 200)
const seed = Number(process.argv[3] || 4242)
const data = GameData.read((f) => fs.readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'))
const game = new K240Game({ data, seed, players: 4 })
const server = new GameServer({ state: game })
const PLAN = ['LIVING QUARTERS', 'SOLAR PANEL', 'LIFE SUPPORT', 'HYDROPONICS', 'HYDRATION PLANT', 'STORAGE FACILITY', 'MINE', 'SOLAR GENERATOR', 'RESIBLOCK', 'POWER STORE', 'WEAPONS FACTORY']

// A seeded random, so runs compare
let state = seed
const random = (n: number): number => {
  state = (state * 1103515245 + 12345) & 0x7fffffff
  return Math.floor(state / 0x80000000 * n)
}

let sent = 0
/** A client of the server under a name, acting on what it is sent only. */
const client = (name: string): SoakClient => {
  const socket = new LocalSocket(server, { schedule: (fn) => fn() })
  const c = new GameClient<K240View, Fields, Fields, Order>({ socket, name })
  c.onTick = () => {}
  const receive = c.receive.bind(c)
  c.receive = (text: string): void => {
    sent += text.length
    receive(text)
  }
  return Object.assign(c, { local: socket })
}

/** A client's turn: its messages read, past its briefing, its funds, a building tried on its first colony. */
const play = (c: SoakClient): void => {
  const s = c.state
  if (!s) return
  if (s.phase === 'briefing') c.act({ type: 'play' })
  if (s.phase !== 'playing' || !s.corporation) return
  if (s.corporation.message) c.act({ type: 'read', id: s.corporation.message.id })
  if (!s.corporation.funds.CONSTRUCTION) c.act({ type: 'fund', fund: 'CONSTRUCTION', amount: 100000 })
  const home = s.colonies && s.colonies[0]
  if (home && !home.founding && random(4) === 0) c.act({ type: 'build', slot: home.slot, name: PLAN[random(PLAN.length)], row: 6 + random(24), column: 2 + random(13) })
}

const ann = client('ann')
const clients: (SoakClient | null)[] = [ann]
ann.act({ type: 'scenario', scenario: 1 + random(6) })
ann.act({ type: 'start' })
clients.push(client('bob'), client('cy'))
const gc = global.gc || (() => {})
let spent = 0
let worst = 0
let ticks = 0
let failed: string | null = null
console.log('day   ms/tick  worst  KB sent/tick  view KB  heap MB  seats  players')
const away = [Math.trunc(days / 3), Math.trunc(days / 2)]
while (game.world && ((game.world.clock.days < days && game.phase === 'playing') || game.phase === 'briefing')) {
  const day = game.world.clock.days
  const cy = clients[2]
  if (day === away[0] && cy) {
    cy.local.close()
    clients[2] = null
  }
  if (day === away[1] && !clients[2]) clients[2] = client('cy')
  for (const c of clients) if (c) play(c)
  const before = process.hrtime.bigint()
  server.step()
  const ms = Number(process.hrtime.bigint() - before) / 1e6
  spent += ms
  worst = Math.max(worst, ms)
  ticks++
  if (game.world.clock.days !== day && game.world.clock.days % 25 === 0) {
    gc()
    const view = Math.max(...game.players.map((p) => JSON.stringify(game.viewOf(p)).length))
    console.log([String(game.world.clock.days).padEnd(4), (spent / ticks).toFixed(2).padStart(7), worst.toFixed(1).padStart(6), (sent / ticks / 1024).toFixed(1).padStart(13),
      (view / 1024).toFixed(1).padStart(8), (process.memoryUsage().heapUsed / 1048576).toFixed(1).padStart(8), String(game.world.corporations.count).padStart(6), String(game.players.length).padStart(8)].join('  '))
    spent = 0
    worst = 0
    sent = 0
    ticks = 0
  }
}
const world = game.world
if (!world) throw new Error('the belt is gone')
const seats = game.players.map((p) => p.name + ':' + p.seat).join(' ')
if (game.players.some((p) => !p.seat)) failed = 'a client without a seat (' + seats + ')'
if (world.corporations.count !== 3) failed = 'three seats wanted, ' + world.corporations.count + ' made'
if (game.phase === 'playing' && world.clock.days < days) failed = 'the belt stopped on day ' + world.clock.days
console.log('soak: ' + world.clock.days + ' days, phase ' + game.phase + ', seats ' + seats + (failed ? '; FAILED: ' + failed : '; every client seated, the belt ran'))
process.exit(failed ? 1 : 0)
