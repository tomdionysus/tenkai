// The game's server under Node: a battle built from a scenario, ticked by its clock, reached by WebSockets at
// /game, with the page's files and a /status page on the same port. The game runs only here; each page is a
// client of it. Build the page into remake/out first.
//
//   node local/duneii/remake/server.mjs [port] [host] [scenario]    (default 8060 on 127.0.0.1; a scenario such as
//                                                                    SCENA001 starts in its battle, MAPA2W the map for
//                                                                    mission 2 after a win (MAPA2L a loss), else the
//                                                                    house choice)
//   ... --resume <file>                                                 the game saved in that file, taken up where it
//                                                                    was, with this code
//
// The game is saved to build/saves/server-<port>.json when the server stops (SIGINT, SIGTERM) and on SIGUSR2, so a
// restart with newer code keeps the game: kill <pid>, then start again with --resume build/saves/server-<port>.json.
// The page says the connection was lost; Connect reloads it into the game resumed, at its house.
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
import { BattleBuilder } from './src/BattleBuilder.js'
import { Campaign } from './src/Campaign.js'
import { ComputerPlayer } from './src/ComputerPlayer.js'
import { DuneGame } from './src/DuneGame.js'

const resumeAt = process.argv.indexOf('--resume')
const resumeFrom = resumeAt >= 0 ? process.argv[resumeAt + 1] : null
const args = process.argv.slice(2).filter((a, i, all) => a !== '--resume' && all[i - 1] !== '--resume')
const port = Number(args[0] || 8060)
const host = args[1] || '127.0.0.1'
// A scenario named starts the game in its battle at once; otherwise the campaign starts at the house choice
const startOn = args[2] ? args[2].toUpperCase() : null
const log = new Logger({ level: process.env.DUNE_LOG || 'info' })
const TICK = 1 / 20

const read = (path) => JSON.parse(fs.readFileSync(new URL('./data/' + path, import.meta.url), 'utf8'))
const tables = {}
for (const k of ['units', 'structures', 'landscape', 'houses', 'actions', 'iconmap', 'explosions']) tables[k] = read(k + '.json')
tables.build = read('scripts/BUILD_EMC.json')
tables.team = read('scripts/TEAM_EMC.json')
const strings = read('strings/DUNE_ENG.json')
const scenarios = {}
const scenario = (name) => {
  if (!/^SCEN[AHO]\d{3}$/.test(name || '')) return null
  if (!(name in scenarios)) scenarios[name] = fs.existsSync(new URL('./data/scenarios/' + name + '.json', import.meta.url)) ? read('scenarios/' + name + '.json') : null
  return scenarios[name]
}
const regionFiles = {}
const regions = (letter) => {
  if (!/^[AHO]$/.test(letter || '')) return null
  if (!regionFiles[letter]) regionFiles[letter] = read('strings/REGION' + letter + '_INI.json')
  return regionFiles[letter]
}
const builder = new BattleBuilder({ tables, strings, rate: 1 / TICK })
const makeBattle = (name, mission) => builder.build(scenario(name), mission)
// The house a started scenario is played as: its human brain's
const startHouse = (name) => { const h = Object.values(scenario(name).houses).find((x) => x.Brain === 'H'); return h ? h.house : 1 }
// MAP, a house's letter, a mission and W or L (MAPA2W): the map for that mission, after a win or a loss
const onMap = /^MAP([AHO])(\d)([WL])$/.exec(startOn || '')
const start = onMap ? { house: { H: 0, A: 1, O: 2 }[onMap[1]], mission: Number(onMap[2]), map: onMap[3] === 'W' }
  : startOn ? { house: startHouse(startOn), mission: Campaign.missionOf(startOn) || 1, scenario: startOn } : null
// The computer's player for each house no person plays, with random numbers of its own
const makeComputer = ({ number, house }) => new ComputerPlayer({ number, house, catalogue: builder.catalogue, seed: Date.now() ^ (house << 16) })
// The Options window's saved games, a folder for each port (a test server's apart from the player's)
const slots = new SaveSlots({ folder: new URL('../build/saves/slots-' + port, import.meta.url).pathname, log })
const dune = new DuneGame({ makeBattle, makeComputer, scenario, regions, start: resumeFrom ? null : start, slots })
if (resumeFrom) {
  dune.resume(GameSaves.read(resumeFrom))
  log.info('resumed the game saved in ' + resumeFrom)
}
const saves = new GameSaves({ file: new URL('../build/saves/server-' + port + '.json', import.meta.url).pathname, log })
const game = new GameServer({ state: dune, log })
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
web.listen(port, host, () => log.info(`dune ii server: http://${host}:${port}/ (${startOn || 'the campaign'}; the game at ws://${host}:${port}/game)`))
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
  saves.write(dune)
  await sockets.close()
  web.close()
  process.exit(0)
}
process.on('SIGINT', shutDown)
process.on('SIGTERM', shutDown)
process.on('SIGUSR2', () => saves.write(dune))
