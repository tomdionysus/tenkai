// The server's soak check: one sector served to three clients over LocalSockets, as the Node server serves them
// over WebSockets, played for minutes of game time as fast as it runs: each player wakes an officer and wanders,
// changing keys and firing now and then. Every 500 ticks it prints what a tick costs (the logic, the views and
// deltas sent), how much is sent, and the heap after a collection, so growth (a leak, a view that grows, a tick
// that slows) shows as a trend.
//
//   node --expose-gc --import tsx tools/checks/soak.ts [minutes]       (default 5)
import { GameServer, LocalSocket } from '../../../../server.ts'
import fs from 'fs'
import { GameClient } from '../../../../index.ts'
import { Sector } from '../../server/Sector.ts'
import { Geometry } from '../../common/Geometry.ts'
import type { WreckersClient } from '../../src/ServerLink.ts'
import type { StationData, StickInput } from '../../common/types.ts'

const minutes = Number(process.argv[2] || 5)
// The game's own data files, as the tools wrote them
const tables: Record<string, unknown> = {}
for (const k of ['world', 'officer', 'shots', 'lifts', 'aliens', 'messages', 'officers', 'droids', 'outside', 'battlepod', 'screens', 'terminals']) {
  tables[k] = JSON.parse(fs.readFileSync(new URL('../../data/' + k + '.json', import.meta.url), 'utf8'))
}
const data = tables as unknown as StationData
const server = new GameServer({ state: new Sector(data) })
let sent = 0
const client = (name: string): WreckersClient => {
  const socket = new LocalSocket(server, { schedule: (fn) => fn() })
  const c: WreckersClient = new GameClient({ socket, name })
  c.onTick = () => {}
  const receive = c.receive.bind(c)
  c.receive = (text: string) => { sent += text.length; receive(text) }
  return c
}
const players = [client('a'), client('b'), client('c')]
players.forEach((c, k) => c.act({ wake: k }))

// A seeded random, so runs compare
let seed = 1
const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
const keys = ['up', 'down', 'left', 'right'] as const
const total = Math.round(minutes * 60 / Geometry.tickTime)
const gc = global.gc || (() => {})
let spent = 0
let worst = 0
console.log('tick   ms/tick  worst  KB sent/tick  view KB  heap MB  aliens')
for (let t = 1; t <= total; t++) {
  if (t % 20 === 0) {
    for (const c of players) {
      const input: Partial<StickInput> = { fire: random() < 0.3 }
      input[keys[Math.floor(random() * 4)]] = true
      c.input(input)
    }
  }
  const before = process.hrtime.bigint()
  server.step()
  const ms = Number(process.hrtime.bigint() - before) / 1e6
  spent += ms
  worst = Math.max(worst, ms)
  if (t % 500 === 0) {
    gc()
    const view = JSON.stringify(server.state.view(server.state.players[0])).length
    const aliens = server.state.station.aliens.records.filter((r) => r).length
    console.log([String(t).padEnd(6), (spent / 500).toFixed(2).padStart(7), worst.toFixed(1).padStart(6), (sent / 500 / 1024).toFixed(1).padStart(13),
      (view / 1024).toFixed(1).padStart(8), (process.memoryUsage().heapUsed / 1048576).toFixed(1).padStart(8), String(aliens).padStart(7)].join('  '))
    spent = 0
    worst = 0
    sent = 0
  }
}
