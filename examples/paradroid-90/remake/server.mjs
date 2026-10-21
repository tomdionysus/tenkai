// Paradroid 90's server under Node: the game (Voyage, from the title's start state and the original's exported data, for
// up to four players aboard one ship) ticked at the original's 25 logic passes a second, reached by WebSockets at /game, with the page's files and a /status page on
// the same port. The game runs only here; the page is a client of it. Build the page into remake/out first.
//
//   node remake/server.mjs [port 8070] [host 127.0.0.1]
//
// This file only puts the parts together; each is a class given what it needs.
import fs from 'fs'
import http from 'http'
import { GameServer } from './server/GameServer.js'
import { TickClock } from './server/TickClock.js'
import { WebSocketServer } from './server/WebSocketServer.js'
import { StaticFiles } from './server/StaticFiles.js'
import { StatusReport } from './server/StatusReport.js'
import { Logger } from './server/Logger.js'
import { Names } from './src/Names.js'
import { Voyage } from './game/Voyage.js'
import { GameData } from './src/GameData.js'

const args = process.argv.slice(2)
const port = Number(args[0] || 8070)
const host = args[1] || '127.0.0.1'
const log = new Logger({ level: process.env.PARADROID_LOG || 'info' })
const TICK = 1 / 25

const data = (path) => fs.readFileSync(new URL('./data/' + path, import.meta.url))
const names = new Names(JSON.parse(data('names.json')))
const PLAYERS = 4
const voyage = new Voyage({ state: JSON.parse(data('start.json')), names, data: GameData.read((file) => data(file).toString('utf8')), players: PLAYERS })
const game = new GameServer({ state: voyage, log })
const clock = new TickClock({ tickTime: TICK, tick: () => game.step(), log })
const files = new StaticFiles(new URL('.', import.meta.url).pathname, { allow: ['/index.html', '/out/', '/data/'] })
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
const status = new StatusReport({ state: game.state, clock, sockets })

web.on('error', (e) => {
  log.error('the HTTP server failed', e)
  process.exit(1)
})
web.listen(port, host, () => log.info(`paradroid 90 server: http://${host}:${port}/ (the game at ws://${host}:${port}/game)`))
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
