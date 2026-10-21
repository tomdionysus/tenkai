// A window or full screen of the remake drawn in Node by the client's own classes, over the asteroid view, from a
// game run by the server's classes: a mission from a seed, the given orders done and frames run, then the window
// opened (with options) and the screen written as a PNG, to set beside the original's shot of the same window.
//
//   npx tsx tools/checks/look-window.ts <out.png> <window|screen:name> [options json] [script json] [frames]
//   script: a list of orders ({ type, ... } as the page sends them); "$home" in a value is the first colony's slot
//   e.g. npx tsx tools/checks/look-window.ts build/w.png colonyAnalysis '{}' '[{"type":"fund","fund":"CONSTRUCTION","amount":100000}]' 400
import fs from 'fs'
import { IndexedSurface } from '../../../../index.ts'
import { GameData } from '../../common/GameData.ts'
import { K240Game } from '../../server/game/K240Game.ts'
import { AssetLoader } from '../../src/AssetLoader.ts'
import { AsteroidPainter } from '../../src/AsteroidPainter.ts'
import { WindowArt } from '../../src/WindowArt.ts'
import { TextPainter } from '../../src/TextPainter.ts'
import { TextBlock } from '../../src/TextBlock.ts'
import { MainView } from '../../src/MainView.ts'
import { PlayScreen } from '../../src/PlayScreen.ts'
import { Gui } from '../../src/Gui.ts'
import { Windows } from '../../src/Windows.ts'
import { WINDOWS } from '../../src/windows/index.ts'
import { FULL_SCREENS } from '../../src/screens/index.ts'
import { ClientFiles } from './ClientFiles.ts'
import { ClientPictures } from './ClientPictures.ts'
import type { GameEngine, GameEvent, Screen } from '../../../../index.ts'
import type { FullScreen } from '../../src/FullScreen.ts'
import type { GameWindow } from '../../src/GameWindow.ts'
import type { K240View, Order } from '../../common/types.ts'
import type { K240Player } from '../../server/game/K240Game.ts'
import type { Assets } from '../../src/AssetLoader.ts'
import type { Session } from '../../src/Session.ts'
import type { WindowOptions } from '../../src/types.ts'

/** A window or a full screen, drawn on its own surface. */
export type Painted = GameWindow | FullScreen

/** A step of a look's script: an order as the page sends it, or frames run. */
export type ScriptStep = Order | { type: 'run', frames: number }

/** What a look is made from. */
export interface LookOptions {
  seed?: number[]
  scenario?: number
  script?: ScriptStep[]
  frames?: number
}

/** A game and the client's parts over it. */
export interface Look {
  game: K240Game
  player: K240Player
  gui: Gui
  assets: Assets
  frame: IndexedSurface
  refresh: () => void
  events: GameEvent[]
}

/** The session's stand-in: the view as last made, the orders done at once. */
interface LookSession {
  state: K240View
  act: (o: Order) => number
  several: boolean
}

/** The engine's stand-in: a stack of screens, the pointer at the corner. */
interface LookEngine {
  stack: Screen[]
  showScreen (s: Screen): void
  hideScreen (s: Screen): void
  readonly topScreen: Screen | null
  mouseX: number
  mouseY: number
  mouseButton: number
}

export class WindowLook {
  /** A game and the client's parts over it, in Node. */
  static async make ({ seed = [0xf8, 0x09, 0xf6], scenario = 1, script = [], frames = 200 }: LookOptions = {}): Promise<Look> {
    const data = GameData.read((f) => fs.readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'))
    const game = new K240Game({ data, seed })
    // The first player always has a seat
    const player = game.join('look')!
    game.act(player, { type: 'scenario', scenario })
    game.act(player, { type: 'start' })
    game.act(player, { type: 'play' })
    // Started: the belt and the first corporation are there
    const world = game.world!
    const corporation = world.corporation!
    const home = world.current
    const events: GameEvent[] = []
    const run = (n: number): void => {
      for (let i = 0; i < n; i += 2) {
        game.tick([])
        while (corporation.messages.length) corporation.read(corporation.messages[0].id)
      }
    }
    run(frames)
    for (const order of script) {
      const o: ScriptStep = JSON.parse(JSON.stringify(order).replace(/"\$home"/g, String(home)))
      if (o.type === 'run') run(o.frames)
      else events.push(...(game.act(player, o) || []))
    }
    const assets = await new AssetLoader({ files: new ClientFiles() }).load()
    const session: LookSession = { state: game.viewOf(player), act: (o) => events.push(...(game.act(player, o) || [])), several: false }
    const engine: LookEngine = { stack: [], showScreen (s) { this.stack.push(s) }, hideScreen (s) { this.stack = this.stack.filter((x) => x !== s) }, get topScreen () { return this.stack[this.stack.length - 1] || null }, mouseX: 0, mouseY: 0, mouseButton: 0 }
    const text = new TextPainter({ fonts: assets.fonts, texts: assets.texts })
    const art = new WindowArt({ pictures: assets.pictures, layout: assets.layout })
    // The stand-ins have what the windows use of the engine and the session
    const gui = new Gui({ engine: engine as unknown as GameEngine, session: session as unknown as Session, assets, art, text })
    gui.blocks = new TextBlock({ blocks: assets.layout.textBlocks, text })
    gui.view = PlayScreen.start(assets.layout)
    gui.windows = new Windows({ gui, makers: WINDOWS })
    gui.buildingName = (type: number) => { const b = assets.pictures.groups.surface.buildings[type]; return b ? b.name : String(type) }
    const view = new MainView({ pictures: assets.pictures, asteroid: new AsteroidPainter({ pictures: assets.pictures, rotations: assets.rotations }), art, text, layout: assets.layout })
    const frame = new IndexedSurface({ width: 320, height: 200 })
    gui.frame = frame
    const refresh = () => {
      session.state = game.viewOf(player)
      view.paint(frame, session.state, Object.assign({}, gui.view, { frames: 0, raceKey: assets.races[scenario].key, extracted: [] }))
    }
    refresh()
    return { game, player, gui, assets, frame, refresh, events }
  }

  /** The screen as shown: the view, the window's surface over it, through the window's palette. */
  static write (out: string, look: Look, screen: Painted | null): void {
    const { frame, gui } = look
    const composed = new IndexedSurface({ width: 320, height: 200 })
    composed.blit(frame)
    let palette = gui.windowPalette
    if (screen) {
      screen.paint()
      composed.blit(screen.surface)
      if (screen.picture && screen.picture.palette) palette = screen.picture.palette
    }
    ClientPictures.write(out, composed, palette)
  }
}

if (process.argv[1] && process.argv[1].endsWith('look-window.ts')) {
  const [out, name, optionsArg, scriptArg, framesArg] = process.argv.slice(2)
  const look = await WindowLook.make({ script: JSON.parse(scriptArg || '[]'), frames: Number(framesArg || 200) })
  let screen: Painted | null = null
  if (name && name.startsWith('screen:')) {
    const Make = FULL_SCREENS[name.slice(7) as keyof typeof FULL_SCREENS]
    const made = new Make({ gui: look.gui })
    made.open()
    // The screens looked at are drawn on surfaces of their own (the held screens are not)
    screen = made as FullScreen
  } else if (name) {
    // The building is given by its type, and the one of that type on the watched asteroid opened
    const options: Omit<WindowOptions, 'building'> & { building?: unknown } = JSON.parse(optionsArg || '{}')
    if (options.building) options.building = look.gui.session.state!.watching!.buildings.find((b) => b.type === options.building) || null
    screen = look.gui.windows!.open(name, options as WindowOptions)
  }
  WindowLook.write(out, look, screen)
  console.log('wrote ' + out + (look.events.length ? ' events ' + JSON.stringify(look.events) : ''))
}
