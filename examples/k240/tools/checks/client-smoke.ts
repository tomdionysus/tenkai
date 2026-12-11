// The page played in Node as a player would play it, to catch what throws: the page's own K240Client and
// ClientAssembly, joined to the server's own GameServer through a LocalSocket, with the game in this process. The
// mission set up, then every key pressed, the view clicked over its cells with every building slot, every menu icon
// run, every window and full screen opened, drawn and each of its buttons pressed and released, the belt map
// clicked, and days played with clicks about the view. Every error thrown is reported with what was being done;
// exits 1 if there was one.
//
//   npx tsx tools/checks/client-smoke.ts [seed 1234] [race 1] [days 60]
import { GameServer, LocalSocket } from '../../../../server.ts'
import fs from 'fs'
import { GameData } from '../../common/GameData.ts'
import { K240Game } from '../../server/game/K240Game.ts'
import { ClientAssembly } from '../../src/ClientAssembly.ts'
import { K240Client } from '../../src/K240Client.ts'
import { WINDOWS } from '../../src/windows/index.ts'
import { FULL_SCREENS } from '../../src/screens/index.ts'
import { AsteroidPainter } from '../../src/AsteroidPainter.ts'
import { ClientFiles } from './ClientFiles.ts'
import { HeadlessCanvas } from '../../../../index.ts'
import type { HeadlessListener, Page, Screen } from '../../../../index.ts'
import type { Order } from '../../common/types.ts'
import type { K240Parts } from '../../src/ClientAssembly.ts'

/** The options of a {@link ClientSmoke}. */
export interface ClientSmokeOptions {
  seed: number
  race: number
}

/** An error thrown, with what was being done. */
export interface SmokeError {
  doing: string
  error: string
}

/** A screen over the view as the smoke closes and presses it: a window's EXIT, a screen's close, its buttons. */
type Closable = Screen & {
  done?: () => void
  close?: () => void
  open?: () => void
  buttons?: { buttons?: { x: number, y: number }[] }
}

/** A key listener of the page's window. */
type KeyListener = (event: { code: string, preventDefault (): void }) => void

export class ClientSmoke {
  declare seed: number
  declare race: number
  declare errors: SmokeError[]
  declare doing: string
  declare counts: Record<'clicks' | 'keys' | 'windows' | 'screens' | 'icons' | 'frames', number>
  declare built: number
  declare game: K240Game
  declare server: GameServer<K240Game>
  declare keyListeners: KeyListener[]
  declare client: K240Client
  declare mouse: Record<string, HeadlessListener>
  declare context: CanvasRenderingContext2D
  declare parts: K240Parts

  constructor ({ seed, race }: ClientSmokeOptions) {
    this.seed = seed
    this.race = race
    this.errors = []
    this.doing = 'starting'
    this.counts = { clicks: 0, keys: 0, windows: 0, screens: 0, icons: 0, frames: 0 }
    this.built = 0
  }

  async start (): Promise<void> {
    HeadlessCanvas.install()
    process.on('uncaughtException', (e) => this.error(e))
    const data = GameData.read((f) => fs.readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'))
    this.game = new K240Game({ data, seed: this.seed })
    this.server = new GameServer({ state: this.game })
    const keys: KeyListener[] = []
    this.keyListeners = keys
    // The page's stand-in: its window takes the key listeners, the document is the headless one
    const browser = {
      window: { addEventListener: (name: string, fn: KeyListener) => { if (name === 'keydown') keys.push(fn) } },
      document: globalThis.document,
      hostname: 'local',
      search: ''
    }
    const socket = new LocalSocket(this.server, { schedule: (fn) => fn() })
    const page = browser as unknown as Page
    const assembly = new ClientAssembly({ browser: page, server: '', files: new ClientFiles(), socket })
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

  error (e: unknown): void {
    this.errors.push({ doing: this.doing, error: (e instanceof Error && e.stack) || String(e) })
  }

  /** The handlers the engine runs on a new task (its events) given their turn. */
  settle (): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0))
  }

  /** Frames of the page, the server ticking every second one, each drawn. */
  async frames (n: number): Promise<void> {
    for (let i = 0; i < n; i++) {
      try {
        if (i % 2 === 0) this.server.step()
        this.client.step(1 / 50)
        this.client.draw(this.context)
      } catch (e) {
        this.error(e)
      }
      this.counts.frames++
      if (i % 50 === 49) await this.settle()
    }
    await this.settle()
  }

  async click (x: number, y: number, button = 0, hold = 2): Promise<void> {
    this.counts.clicks++
    try {
      this.mouse.pointermove({ x, y, preventDefault () {}, stopPropagation () {} })
      this.mouse.pointerdown({ x, y, button })
      await this.settle()
      await this.frames(hold)
      this.mouse.pointerup({ x, y, button })
      await this.settle()
      await this.frames(2)
    } catch (e) {
      this.error(e)
    }
  }

  async key (code: string): Promise<void> {
    this.counts.keys++
    try {
      for (const fn of this.keyListeners) fn({ code, preventDefault () {} })
    } catch (e) {
      this.error(e)
    }
    await this.frames(2)
  }

  get state (): K240Parts['session']['state'] {
    return this.parts.session.state
  }

  act (action: Order): void {
    this.parts.session.act(action)
  }

  /** Everything over the view closed, as a player would by its EXIT or a click. */
  async closeAll (): Promise<void> {
    for (let i = 0; i < 30 && this.client.topScreen; i++) {
      const top: Closable = this.client.topScreen
      try {
        if (top.done) top.done()
        else if (top.close) top.close()
        else this.client.hideScreen(top)
      } catch (e) {
        this.error(e)
      }
      await this.frames(2)
    }
  }

  async run (days: number): Promise<void> {
    this.doing = 'the mission set up'
    this.act({ type: 'scenario', scenario: this.race })
    this.act({ type: 'start' })
    this.act({ type: 'play' })
    await this.frames(20)
    await this.closeAll()
    this.act({ type: 'fund', fund: 'CONSTRUCTION', amount: 150000 })
    this.act({ type: 'fund', fund: 'VEHICLES', amount: 50000 })
    this.act({ type: 'fund', fund: 'MISSILES', amount: 30000 })
    await this.frames(4)

    this.doing = 'building by hand: every slot, a grid of the view'
    for (let slot = 0; slot < 10; slot++) {
      await this.key('Digit' + slot)
      for (let y = 60; y < 170; y += 23) {
        for (let x = 40; x < 280; x += 37) await this.click(x, y)
      }
      await this.closeAll()
    }

    // The mission is under way
    const world = this.game.world!
    const home = world.asteroid(world.current)
    this.built = home && home.colony ? home.colony.buildings.length - 1 : 0

    this.doing = 'a few days played'
    await this.frames(Math.min(days, 20) * 100)
    await this.closeAll()

    for (const code of ['Space', 'Space', 'KeyD', 'KeyD', 'KeyS', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'KeyP', 'KeyV',
      'F1', 'F2', 'F10', 'Escape', 'Enter', 'KeyA', 'Backspace']) {
      this.doing = 'the key ' + code + ' on the view'
      await this.key(code)
      await this.click(300, 190)
      await this.closeAll()
    }

    for (const rotation of [0, 1, 2, 3]) {
      this.doing = 'clicking buildings in rotation ' + rotation
      const a = this.state && this.state.watching
      for (const b of (a && a.buildings) || []) {
        const p = AsteroidPainter.place(b.cells[0][0], b.cells[0][1])
        await this.click(p.x + 8, p.y - 2)
        await this.closeAll()
      }
      await this.key('ArrowRight')
    }

    for (const mode of ['demolish', 'ships'] as const) {
      this.doing = 'clicks about the view in ' + mode + ' mode'
      this.parts.gui.view.click = mode
      for (let y = 60; y < 170; y += 31) {
        for (let x = 40; x < 280; x += 47) {
          await this.click(x, y)
          await this.closeAll()
        }
      }
      this.parts.gui.view.click = 'build'
    }

    const icons = Object.keys(this.parts.gui.layout.icons).map(Number)
    for (const icon of icons) {
      this.doing = 'menu icon ' + icon
      this.counts.icons++
      try {
        this.parts.input.commands.run(icon)
      } catch (e) {
        this.error(e)
      }
      await this.frames(4)
      await this.pressButtons()
      await this.closeAll()
    }
    this.parts.gui.view.mode = 'asteroid'

    this.doing = 'the right button: the main menu, each of its icons'
    await this.click(160, 100, 2, 4)
    await this.pressButtons()
    await this.closeAll()

    for (const name of Object.keys(WINDOWS)) {
      this.doing = 'the window ' + name
      this.counts.windows++
      const a = this.state && this.state.watching
      const ship = ((a && a.ships) || []).find((s) => s.owner === 'player') || null
      const building = ((a && a.buildings) || [])[0] || null
      try {
        this.parts.gui.windows!.open(name, { building, ship })
      } catch (e) {
        this.error(e)
      }
      await this.frames(4)
      await this.pressButtons()
      await this.closeAll()
    }

    for (const name of Object.keys(FULL_SCREENS)) {
      this.doing = 'the full screen ' + name
      this.counts.screens++
      try {
        const screen: Closable | undefined = this.parts.gui.full[name as keyof typeof FULL_SCREENS]
        if (screen!.open) screen!.open()
      } catch (e) {
        this.error(e)
      }
      await this.frames(4)
      for (const [x, y] of [[40, 40], [160, 100], [280, 180], [20, 190]]) await this.click(x, y)
      await this.key('Escape')
      await this.closeAll()
    }

    this.doing = 'the belt map clicked about'
    try {
      this.parts.gui.picker!.show()
    } catch (e) {
      this.error(e)
    }
    await this.frames(4)
    for (let y = 20; y < 200; y += 45) {
      for (let x = 20; x < 320; x += 60) await this.click(x, y)
    }
    await this.closeAll()

    this.doing = 'days played with clicks about the view'
    for (let d = 0; d < days && this.state!.phase === 'playing'; d++) {
      await this.frames(100)
      await this.click(40 + (d * 53) % 240, 60 + (d * 37) % 110)
      if (d % 5 === 0) await this.closeAll()
    }
    await this.closeAll()
  }

  /** Each button of the screen on top pressed and released (what opens is closed again before the next). */
  async pressButtons (): Promise<void> {
    const top: Closable | null = this.client.topScreen
    if (!top || !top.buttons || !Array.isArray(top.buttons.buttons)) return
    const boxes = top.buttons.buttons.slice()
    for (const b of boxes) {
      if (this.client.topScreen !== top) break
      await this.click(top.x + b.x + 4, top.y + b.y + 4)
      while (this.client.topScreen && this.client.topScreen !== top) {
        const over: Closable = this.client.topScreen
        if (over.done) over.done()
        else if (over.close) over.close()
        else this.client.hideScreen(over)
        await this.frames(2)
      }
    }
  }

  report (): void {
    console.log('client smoke: ' + Object.entries(this.counts).map(([k, v]) => v + ' ' + k).join(', ') + '; day ' + (this.state ? this.state.day : '?') +
      ', phase ' + (this.state ? this.state.phase : '?') + ', ' + this.built + ' buildings put up by hand; ' + this.errors.length + ' errors')
    const seen = new Set()
    for (const e of this.errors) {
      const key = e.doing + e.error.split('\n').slice(0, 2).join()
      if (seen.has(key)) continue
      seen.add(key)
      console.log('\n-- while ' + e.doing + ':\n' + e.error.split('\n').slice(0, 6).join('\n'))
    }
  }
}

if (process.argv[1] && process.argv[1].endsWith('client-smoke.ts')) {
  const [seed, race, days] = process.argv.slice(2).map(Number)
  const smoke = new ClientSmoke({ seed: seed || 1234, race: race || 1 })
  await smoke.start()
  await smoke.run(days || 60)
  smoke.report()
  process.exit(smoke.errors.length ? 1 : 0)
}
