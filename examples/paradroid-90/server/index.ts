// Paradroid 90's server under Node: the game (Voyage, from the title's start state and the original's exported data, for
// up to four players aboard one ship) ticked at the original's 25 logic passes a second, reached by WebSockets at /game, with the page's files and a /status page on
// the same port. The game runs only here; the page is a client of it. Build the page into dist first.
//
//   npx tsx server/index.ts [port 8070] [host 127.0.0.1]
//
// This file only puts the parts together; each is a class given what it needs.
import { GameServer, TickClock, WebSocketServer, StaticFiles, StatusReport, Logger } from '../../../server.ts'
import fs from 'fs'
import http from 'http'
import { Names } from '../common/Names.ts'
import { Voyage } from './game/Voyage.ts'
import { GameData } from '../common/GameData.ts'
import type { Fields, LogLevel } from '../../../server.ts'
import type { ClientMessage } from '../../../index.ts'
import type { NamesData, PlayerInput, StartState } from '../common/types.ts'

const args = process.argv.slice(2)
const port = Number(args[0] || 8070)
const host = args[1] || '127.0.0.1'
// PARADROID_LOG names the lowest level written (a name the Logger does not know writes every level)
const log = new Logger({ level: (process.env.PARADROID_LOG || 'info') as LogLevel })
const TICK = 1 / 25

const data = (path: string): Buffer => fs.readFileSync(new URL('../data/' + path, import.meta.url))
// The game's own data files, as the exporters wrote them
const names = new Names(JSON.parse(data('names.json').toString()) as NamesData)
const PLAYERS = 4
const voyage = new Voyage({ state: JSON.parse(data('start.json').toString()) as StartState, names, data: GameData.read((file) => data(file).toString('utf8')), players: PLAYERS })
const game = new GameServer<Voyage, ClientMessage<Fields, PlayerInput>>({ state: voyage, log })
const clock = new TickClock({ tickTime: TICK, tick: () => game.step(), log })
const files = new StaticFiles(new URL('..', import.meta.url).pathname, { allow: ['/index.html', '/dist/', '/data/', '/assets/'] })
const web = http.createServer((req, res) => {
  if (req.url!.split('?')[0] === '/status') return status.serve(req, res)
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
