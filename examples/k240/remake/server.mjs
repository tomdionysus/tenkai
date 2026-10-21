// K240's server under Node: the game (K240Game: the setup, then the belt) ticked at the original's rate, reached by
// WebSockets at /game, with the page's files and a /status page on the same port. The game runs only here; the page
// is a client of it. Build the page into remake/out first.
//
//   node remake/server.mjs [port 8080] [host 127.0.0.1]
//   ... --resume <file>        the game saved in that file, taken up where it was, with this code
//   ... --players <n>          how many may play in the belt (default 1: the original's single player; with several
//                              seats the belt's time is never held, and a player's seat is kept under their name)
//
// The game is saved to build/saves/server-<port>.json when the server stops (SIGINT, SIGTERM) and on SIGUSR2, so a
// restart with newer code keeps the game.
//
// This file only puts the parts together; each is a class given what it needs.
import fs from 'fs'
import http from 'http'
import { GameServer } from './server/GameServer.js'
import { GameSaves } from './server/GameSaves.js'
import { SaveSlots } from './server/SaveSlots.js'
import { TickClock } from './server/TickClock.js'
import { WebSocketServer } from './server/WebSocketServer.js'
import { StaticFiles } from './server/StaticFiles.js'
import { StatusReport } from './server/StatusReport.js'
import { Logger } from './server/Logger.js'
import { GameData } from './src/GameData.js'
import { K240Game } from './game/K240Game.js'

const option = (name) => {
  const at = process.argv.indexOf(name)
  return at >= 0 ? process.argv[at + 1] : null
}
const resumeFrom = option('--resume')
const players = Math.max(1, Math.min(8, Number(option('--players')) || 1))
const args = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'))
const port = Number(args[0] || 8080)
const host = args[1] || '127.0.0.1'
const log = new Logger({ level: process.env.K240_LOG || 'info' })

const data = GameData.read((file) => fs.readFileSync(new URL('./data/' + file, import.meta.url), 'utf8'))
const slots = new SaveSlots({ folder: new URL('../build/saves/slots-' + port, import.meta.url).pathname, log })
const k240 = new K240Game({ data, slots, seed: Date.now(), players })
if (resumeFrom) {
  k240.resume(GameSaves.read(resumeFrom))
  log.info('resumed the game saved in ' + resumeFrom)
}
const saves = new GameSaves({ file: new URL('../build/saves/server-' + port + '.json', import.meta.url).pathname, log })
const game = new GameServer({ state: k240, log })
const clock = new TickClock({ tickTime: K240Game.TICK, tick: () => game.step(), log })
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
web.listen(port, host, () => log.info(`k240 server: http://${host}:${port}/ (the game at ws://${host}:${port}/game)`))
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
  saves.write(k240)
  await sockets.close()
  web.close()
  process.exit(0)
}
process.on('SIGINT', shutDown)
process.on('SIGTERM', shutDown)
process.on('SIGUSR2', () => saves.write(k240))
