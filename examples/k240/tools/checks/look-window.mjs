// A window or full screen of the remake drawn in Node by the client's own classes, over the asteroid view, from a
// game run by the server's classes: a mission from a seed, the given orders done and frames run, then the window
// opened (with options) and the screen written as a PNG, to set beside the original's shot of the same window.
//
//   node tools/checks/look-window.mjs <out.png> <window|screen:name> [options json] [script json] [frames]
//   script: a list of orders ({ type, ... } as the page sends them); "$home" in a value is the first colony's slot
//   e.g. node tools/checks/look-window.mjs build/w.png colonyAnalysis '{}' '[{"type":"fund","fund":"CONSTRUCTION","amount":100000}]' 400
import fs from 'fs'
import { IndexedSurface } from '../../../../index.js'
import { GameData } from '../../remake/src/GameData.js'
import { K240Game } from '../../remake/game/K240Game.js'
import { AssetLoader } from '../../remake/client/AssetLoader.js'
import { AsteroidPainter } from '../../remake/client/AsteroidPainter.js'
import { WindowArt } from '../../remake/client/WindowArt.js'
import { TextPainter } from '../../remake/client/TextPainter.js'
import { TextBlock } from '../../remake/client/TextBlock.js'
import { MainView } from '../../remake/client/MainView.js'
import { PlayScreen } from '../../remake/client/PlayScreen.js'
import { Gui } from '../../remake/client/Gui.js'
import { Windows } from '../../remake/client/Windows.js'
import { WINDOWS } from '../../remake/client/windows/index.js'
import { FULL_SCREENS } from '../../remake/client/screens/index.js'
import { ClientFiles } from './ClientFiles.mjs'
import { ClientPictures } from './ClientPictures.mjs'

export class WindowLook {
  /** A game and the client's parts over it, in Node. */
  static async make ({ seed = [0xf8, 0x09, 0xf6], scenario = 1, script = [], frames = 200 } = {}) {
    const data = GameData.read((f) => fs.readFileSync(new URL('../../remake/data/' + f, import.meta.url), 'utf8'))
    const game = new K240Game({ data, seed })
    const player = game.join('look')
    game.act(player, { type: 'scenario', scenario })
    game.act(player, { type: 'start' })
    game.act(player, { type: 'play' })
    const home = game.world.current
    const events = []
    const run = (n) => {
      for (let i = 0; i < n; i += 2) {
        game.tick([])
        while (game.world.corporation.messages.length) game.world.corporation.read(game.world.corporation.messages[0].id)
      }
    }
    run(frames)
    for (const order of script) {
      const o = JSON.parse(JSON.stringify(order).replace(/"\$home"/g, String(home)))
      if (o.type === 'run') run(o.frames)
      else events.push(...(game.act(player, o) || []))
    }
    const assets = await new AssetLoader({ files: new ClientFiles() }).load()
    const session = { state: game.view(player), act: (o) => events.push(...(game.act(player, o) || [])), several: false }
    const engine = { stack: [], showScreen (s) { this.stack.push(s) }, hideScreen (s) { this.stack = this.stack.filter((x) => x !== s) }, get topScreen () { return this.stack[this.stack.length - 1] || null }, mouseX: 0, mouseY: 0, mouseButton: 0 }
    const text = new TextPainter({ fonts: assets.fonts, texts: assets.texts })
    const art = new WindowArt({ pictures: assets.pictures, layout: assets.layout })
    const gui = new Gui({ engine, session, assets, art, text })
    gui.blocks = new TextBlock({ blocks: assets.layout.textBlocks, text })
    gui.view = PlayScreen.start(assets.layout)
    gui.windows = new Windows({ gui, makers: WINDOWS })
    gui.buildingName = (type) => { const b = assets.pictures.groups.surface.buildings[type]; return b ? b.name : String(type) }
    const view = new MainView({ pictures: assets.pictures, asteroid: new AsteroidPainter({ pictures: assets.pictures, rotations: assets.rotations }), art, text, layout: assets.layout })
    const frame = new IndexedSurface({ width: 320, height: 200 })
    gui.frame = frame
    const refresh = () => {
      session.state = game.view(player)
      view.paint(frame, session.state, Object.assign({}, gui.view, { frames: 0, raceKey: assets.races[scenario].key, extracted: [] }))
    }
    refresh()
    return { game, player, gui, assets, frame, refresh, events }
  }

  /** The screen as shown: the view, the window's surface over it, through the window's palette. */
  static write (out, look, screen) {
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

if (process.argv[1] && process.argv[1].endsWith('look-window.mjs')) {
  const [out, name, optionsArg, scriptArg, framesArg] = process.argv.slice(2)
  const look = await WindowLook.make({ script: JSON.parse(scriptArg || '[]'), frames: Number(framesArg || 200) })
  let screen = null
  if (name && name.startsWith('screen:')) {
    const Make = FULL_SCREENS[name.slice(7)]
    screen = new Make({ gui: look.gui })
    screen.open()
  } else if (name) {
    const options = JSON.parse(optionsArg || '{}')
    if (options.building) options.building = look.gui.session.state.watching.buildings.find((b) => b.type === options.building) || null
    screen = look.gui.windows.open(name, options)
  }
  WindowLook.write(out, look, screen)
  console.log('wrote ' + out + (look.events.length ? ' events ' + JSON.stringify(look.events) : ''))
}
