// The game's server under Node: the sector built from data, ticked by its clock, reached by real WebSockets
// at /game, with the page's files and a /status page on the same port. The game runs only here; each page is a
// client of it (src/ServerLink.ts). Build the bundle into dist first.
//
//   npx tsx examples/wreckers/server/index.ts [port] [host]     (default 8053 on 127.0.0.1; 0.0.0.0 for other machines)
//   http://<host>:<port>/          the page, which finds the game at its own /game
//   http://<host>:<port>/status    how the game and the server stand
//
// This file only puts the parts together (server/README.md); each is a class given what it needs.
import { GameServer, TickClock, WebSocketServer, StaticFiles, StatusReport, Logger } from '../../../server.ts'
import fs from 'fs'
import http from 'http'
import { Sector } from './Sector.ts'
import { Geometry } from '../common/Geometry.ts'
import type { StationData } from '../common/types.ts'
import type { LogLevel } from '../../../server.ts'

const port = Number(process.argv[2] || 8053)
const host = process.argv[3] || '127.0.0.1'
// WRECKERS_LOG names the lowest level written (a name the Logger does not know writes every level)
const log = new Logger({ level: (process.env.WRECKERS_LOG || 'info') as LogLevel })

// The game's own data files (data/<name>.json), as the tools wrote them
const tables: Record<string, unknown> = {}
for (const k of ['world', 'officer', 'shots', 'lifts', 'aliens', 'messages', 'officers', 'droids', 'outside', 'battlepod', 'screens', 'terminals']) {
  tables[k] = JSON.parse(fs.readFileSync(new URL('../data/' + k + '.json', import.meta.url), 'utf8'))
}
const data = tables as unknown as StationData
const game = new GameServer({ state: new Sector(data), log })
const clock = new TickClock({ tickTime: Geometry.tickTime, tick: () => game.step(), log })
const files = new StaticFiles(new URL('..', import.meta.url).pathname, { allow: ['/index.html', '/check.html', '/frontend.html', '/menu.html', '/screens.html', '/terminals.html', '/dist/', '/data/', '/assets/'] })
const web = http.createServer((req, res) => {
  if ((req.url || '').split('?')[0] === '/status') return status.serve(req, res)
  if (!files.serve(req, res)) {
    res.writeHead(405, { 'Content-Type': 'text/plain' })
    res.end('not allowed\n')
  }
})
// Slow or idle HTTP clients do not hold sockets open
web.headersTimeout = 10000
web.requestTimeout = 30000
web.keepAliveTimeout = 5000
const sockets = new WebSocketServer({ http: web, server: game, path: '/game', log })
const status = new StatusReport({ state: game.state, clock, sockets, title: 'Wreckers' })

web.on('error', (e) => {
  log.error('the HTTP server failed', e)
  process.exit(1)
})
web.listen(port, host, () => log.info(`wreckers server: http://${host}:${port}/ (the game at ws://${host}:${port}/game)`))
sockets.start()
clock.start()

// An error nothing caught is logged; the game goes on (the parts catch their own, so this is a last resort)
process.on('uncaughtException', (e) => log.error('uncaught', e))
process.on('unhandledRejection', (e) => log.error('unhandled rejection', e))
// Stopped (Ctrl-C, or a kill): the clock stops and every client is told, ending the game in each page, before it
// exits
let stopping = false
const shutDown = async () => {
  if (stopping) return
  stopping = true
  log.info('stopping')
  clock.stop()
  await sockets.close()
  web.close()
  process.exit(0)
}
process.on('SIGINT', shutDown)
process.on('SIGTERM', shutDown)
