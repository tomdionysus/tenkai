// Two pages played in Node on one server, as two players share a belt: each the page's own K240Client and
// ClientAssembly (client-smoke.ts's smoke run, every key, click, window and screen), joined by name to one
// GameServer for several players through LocalSockets. Ann sets the belt up and plays some days (her page's every
// window is client-smoke.ts's own run); Bob joins the running belt into a new seat and plays his whole smoke run while
// Ann's page keeps drawing; Ann's page then closes and opens again and takes her seat back by her name. Checks what each page is sent (its own seat, the other's colony as a rival's,
// time never held) and reports every error thrown; exits 1 if there was one or a check failed.
//
//   npx tsx tools/checks/client-several.ts [seed 1234] [race 1] [days 30]
import { GameServer, LocalSocket } from '../../../../server.ts'
import fs from 'fs'
import { GameData } from '../../common/GameData.ts'
import { K240Game } from '../../server/game/K240Game.ts'
import { ClientAssembly } from '../../src/ClientAssembly.ts'
import { K240Client } from '../../src/K240Client.ts'
import { ClientSmoke } from './client-smoke.ts'
import { ClientFiles } from './ClientFiles.ts'
import { HeadlessCanvas } from '../../../../index.ts'
import type { Page } from '../../../../index.ts'
import type { K240Player } from '../../server/game/K240Game.ts'

/** The options of a {@link SharedPage}. */
interface SharedPageOptions {
  game: K240Game
  server: GameServer<K240Game>
  name: string
  race: number
}

/** A key listener of the page's window. */
type KeyListener = ClientSmoke['keyListeners'][number]

/** A page of client-smoke's, on a server shared with other pages, joining under a name of its own. */
class SharedPage extends ClientSmoke {
  declare name: string
  declare others: SharedPage[]
  declare socket: LocalSocket

  constructor ({ game, server, name, race }: SharedPageOptions) {
    super({ seed: 0, race })
    this.game = game
    this.server = server
    this.name = name
    this.others = []
  }

  async start (): Promise<void> {
    HeadlessCanvas.install()
    const keys: KeyListener[] = []
    this.keyListeners = keys
    // The page's stand-in: its window takes the key listeners, the document is the headless one
    const browser = {
      window: { addEventListener: (name: string, fn: KeyListener) => { if (name === 'keydown') keys.push(fn) } },
      document: globalThis.document,
      hostname: 'local',
      search: '?name=' + this.name
    }
    this.socket = new LocalSocket(this.server, { schedule: (fn) => fn() })
    const page = browser as unknown as Page
    const assembly = new ClientAssembly({ browser: page, server: '', files: new ClientFiles(), socket: this.socket })
    const client = this.client = new K240Client({ assembly, browser: page, startScreen: null })
    client.scale = 1
    client.x = 0
    client.y = 0
    const canvas = new HeadlessCanvas(320, 200)
    client.attach(canvas.asCanvas())
    this.mouse = canvas.listeners
    this.context = canvas.context2D()
    await client.init()
    // Built by init
    this.parts = client.parts!
    await this.settle()
  }

  /** Frames of this page with the server ticking, the other pages drawing what they are sent meanwhile. */
  async frames (n: number): Promise<void> {
    await super.frames(n)
    for (const page of this.others) {
      try {
        page.client.step(n / 50)
        page.client.draw(page.context)
      } catch (e) {
        page.error(e)
      }
    }
  }

  /** The page closed: its player leaves the server. */
  async close (): Promise<void> {
    this.socket.close()
    await this.settle()
  }
}

const [seed, race, days] = process.argv.slice(2).map(Number)
process.on('uncaughtException', (e) => console.log('uncaught: ' + e.stack))
const data = GameData.read((f) => fs.readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'))
const game = new K240Game({ data, seed: seed || 1234, players: 4 })
const server = new GameServer({ state: game })
const failed: string[] = []
const check = (what: string, ok: boolean): void => { if (!ok) failed.push(what) }
/** A player here by name. */
const playerNamed = (name: string): K240Player | undefined => game.players.find((p) => p.name === name)

const ann = new SharedPage({ game, server, name: 'ann', race: race || 1 })
await ann.start()
ann.doing = 'the belt set up, days played'
ann.act({ type: 'scenario', scenario: race || 1 })
ann.act({ type: 'start' })
ann.act({ type: 'play' })
ann.act({ type: 'fund', fund: 'CONSTRUCTION', amount: 150000 })
await ann.frames(500)
await ann.key('Digit1')
for (let x = 40; x < 280; x += 37) await ann.click(x, 100)
await ann.closeAll()
check('Ann plays seat 1', playerNamed('ANN')!.seat === 1)

const bob = new SharedPage({ game, server, name: 'bob', race: race || 1 })
await bob.start()
bob.others = [ann]
check('Bob is briefed for his own seat on joining', bob.state!.phase === 'briefing' && !!bob.state!.briefing)
await bob.run(days || 30)
// (the smoke run counts the first seat's buildings: Bob's are his own colony's)
// The belt is under way from here on
const world = game.world!
const bobs = world.coloniesOf(2)[0]
bob.built = bobs ? bobs.colony.buildings.length - 1 : 0
const seatOf = (name: string): number | null | undefined => (playerNamed(name) || { seat: undefined }).seat
check('Bob plays seat 2', seatOf('BOB') === 2)
check('several play: the pages hold nothing', bob.parts.session.several && ann.parts.session.several && !world.held && !world.stopped)
const bobsHome = world.coloniesOf(2)[0]
if (bobsHome) {
  const seen = (ann.state!.asteroids || []).find((a) => a.slot === bobsHome.slot)
  check('Ann sees Bob\'s colony as a rival\'s, with his name', !!seen && seen.owner === 'rival' && seen.by === 'BOB')
  check('Bob sees his own colony as his', (bob.state!.colonies || []).some((c) => c.slot === bobsHome.slot))
}
check('Bob\'s page shows his corporation, not Ann\'s', bob.state!.corporation!.money === world.corporations.seat(2)!.money)

await ann.close()
bob.others = []
const date = world.clock.date
await bob.frames(200)
check('Ann gone, the belt runs on', world.clock.date !== date && world.corporations.count === 2)
const back = new SharedPage({ game, server, name: 'ann', race: race || 1 })
await back.start()
back.others = [bob]
await back.frames(20)
check('Ann takes her seat back by name', seatOf('ANN') === 1 && back.state!.phase === game.phaseOf(playerNamed('ANN')!))

let errors = 0
for (const [who, page] of [['ann', ann], ['bob', bob], ['ann again', back]] as [string, SharedPage][]) {
  process.stdout.write(who + ': ')
  page.report()
  errors += page.errors.length
}
console.log('client several: ' + world.corporations.count + ' seats, day ' + world.clock.days + ', phase ' + game.phase + '; ' + (failed.length ? 'failed: ' + failed.join('; ') : 'every check held'))
process.exit(errors || failed.length ? 1 : 0)
