// Blood's server under Node: the game (server/game, Blood's rules; Tenkai's server kit round it) at Blood's 30
// ticks a second, reached by WebSockets at /game, with the page's files and a /status page on the same port. The
// game runs only here; the page is a client of it. Build the page into dist first.
//
//   node server/index.mjs [--port 8053] [--host 127.0.0.1] [--map e1m1] [--mode coop|bloodbath|single] [--difficulty 2] [--monsters off] [--cheats]
//
// This file only puts the parts together; each is a class given what it needs.
import http from 'http'
import { GameServer, TickClock, WebSocketServer, StaticFiles, StatusReport, Logger } from '../../../server.js'
import Session from './game/Session.mjs'
import { TICK_RATE } from './game/Game.mjs'

const args = process.argv.slice(2)
const opt = (name, d) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : d }
const port = Number(opt('port', process.env.PORT || 8053))
const host = opt('host', undefined)
const mode = { single: 0, coop: 1, bloodbath: 2 }[opt('mode', 'coop')] ?? 1
const log = new Logger({ level: process.env.BLOOD_LOG || 'info' })

const session = new Session({
  map: opt('map', 'e1m1'), mode, difficulty: Number(opt('difficulty', 2)), monsters: opt('monsters', mode === 2 ? 'off' : 'on') !== 'off',
  cheats: args.includes('--cheats'), log
})
const game = new GameServer({ state: session, log })
const clock = new TickClock({ tickTime: 1 / TICK_RATE, tick: () => game.step(), log })
const files = new StaticFiles(new URL('..', import.meta.url).pathname, { allow: ['/index.html', '/fly.html', '/status.html', '/dist/', '/data/', '/assets/', '/status/', '/build/'] })
const web = http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/status') return status.serve(req, res)
  if (!files.serve(req, res)) {
    res.writeHead(405, { 'Content-Type': 'text/plain' })
    res.end('not allowed\n')
  }
})
web.headersTimeout = 10000
web.requestTimeout = 30000
web.keepAliveTimeout = 5000
const sockets = new WebSocketServer({ http: web, server: game, path: '/game', log })
const status = new StatusReport({ state: session, clock, sockets, title: 'Blood' })

web.on('error', (e) => {
  log.error('the HTTP server failed', e)
  process.exit(1)
})
web.listen(port, host, () => log.info(`Blood server: http://${host || '127.0.0.1'}:${port}/ (the game at ws://${host || '127.0.0.1'}:${port}/game), mode ${['single', 'coop', 'bloodbath'][mode]}`))
sockets.start()
clock.start()

process.on('uncaughtException', (e) => log.error('uncaught', e))
process.on('unhandledRejection', (e) => log.error('unhandled rejection', e))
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
