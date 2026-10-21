// The one place the client is built: the assets loaded, the GameClient made before the server is found (the
// session reads and sends through it), every part given what it uses, the full screens and windows made, the
// server found and joined with the client's callbacks wired to the parts.

import { GameClient, ServerFinder, ServerConfig, Cursor } from '../../../../index.js'
import { AssetLoader } from './AssetLoader.js'
import { Session } from './Session.js'
import { Gui } from './Gui.js'
import { TextPainter } from './TextPainter.js'
import { TextBlock } from './TextBlock.js'
import { WindowArt } from './WindowArt.js'
import { AsteroidPainter } from './AsteroidPainter.js'
import { MainView } from './MainView.js'
import { PlayScreen } from './PlayScreen.js'
import { Effects } from './Effects.js'
import { PlayInput } from './PlayInput.js'
import { Commands } from './Commands.js'
import { PopupMenu } from './PopupMenu.js'
import { MessageWindow } from './MessageWindow.js'
import { Windows } from './Windows.js'
import { WINDOWS } from './windows/index.js'
import { SetupScreen } from './SetupScreen.js'
import { AlienChoiceScreen } from './AlienChoiceScreen.js'
import { BriefingScreen } from './BriefingScreen.js'
import { BeltMap } from './BeltMap.js'
import { SoundPlayer } from './SoundPlayer.js'
import { FULL_SCREENS } from './screens/index.js'

export class ClientAssembly {
  /**
   * @param {object} options
   * @param {Page} options.browser
   * @param {string} options.server The server's suggested address
   * @param {object} [options.files] Where the assets are read (default the page's server)
   * @param {object} [options.socket] A connection to the server made already (the checks' LocalSocket; default the
   *   server found from the page)
   */
  constructor ({ browser, server, files = null, socket = null }) {
    this.browser = browser
    this.server = server
    this.files = files
    this.socket = socket
    this.parts = null
  }

  async build (engine) {
    const assets = await new AssetLoader({ files: this.files || AssetLoader.browserFiles(this.browser) }).load()
    // The player's name (?name=, else 'player'): a seat in the belt is taken back under it
    const client = new GameClient({ name: ClientAssembly.playerName(this.browser.search), tickTime: 1 / 25 })
    const session = new Session({ client })
    const text = new TextPainter({ fonts: assets.fonts, texts: assets.texts })
    const art = new WindowArt({ pictures: assets.pictures, layout: assets.layout })
    const sounds = new SoundPlayer({ engine, table: assets.sounds })
    const gui = new Gui({ engine, session, assets, art, text, sounds })
    gui.blocks = new TextBlock({ blocks: assets.layout.textBlocks, text })
    const view = PlayScreen.start(assets.layout)
    gui.view = view
    const windows = new Windows({ gui, makers: WINDOWS })
    gui.windows = windows
    const full = {}
    for (const [name, Make] of Object.entries(FULL_SCREENS)) full[name] = new Make({ gui })
    gui.full = full
    let commands = null
    const menus = {}
    const menu = (name) => {
      if (!menus[name]) menus[name] = new PopupMenu({ gui, menu: name, command: (icon) => commands.run(icon) })
      menus[name].show()
    }
    const beltMap = new BeltMap({ gui, view, menu: () => menu('beltMap') })
    gui.picker = beltMap
    const setup = new SetupScreen({ gui, alien: () => alien.open(), saves: (saving) => windows.open('saves', { saving }) })
    const alien = new AlienChoiceScreen({ gui, back: () => {} })
    const briefing = new BriefingScreen({ gui })
    commands = new Commands({
      gui,
      view,
      open: {
        setup: () => setup.open(),
        sciTek: () => full.sciTek && full.sciTek.open(),
        beltMap: () => beltMap.show(),
        asteroidView: () => beltMap.close(),
        spyMap: () => full.spyMap && full.spyMap.open(),
        window: (name) => windows.open(name),
        pause: () => full.pause && full.pause.open()
      }
    })
    const messages = new MessageWindow({ gui })
    const asteroid = new AsteroidPainter({ pictures: assets.pictures, rotations: assets.rotations })
    const mainView = new MainView({ pictures: assets.pictures, asteroid, art, text, layout: assets.layout, rules: assets.rules })
    const effects = new Effects({ gui })
    const play = new PlayScreen({ gui, view: mainView, messages, state: view, effects })
    const input = new PlayInput({
      gui,
      view,
      commands,
      open: {
        menu: () => menu('main'),
        shipOrders: (ship) => windows.open('shipOrders', { ship }),
        window: (name, options) => windows.open(name, options),
        demolish: (building) => windows.open('demolish', { building }),
        building: (building) => windows.building(building, input.buildingName(building.type)),
        version: () => full.version && full.version.open()
      }
    })
    gui.buildingName = (type) => input.buildingName(type)
    input.mainView = mainView
    const cursor = new Cursor()
    for (const [shape, name] of ['pointer.arrow', 'pointer.target', 'pointer.build'].entries()) {
      const p = assets.pictures.get(name)
      cursor.define(shape, p.surface.toCanvas(assets.palettes.game), p.anchor[0], p.anchor[1])
    }
    this.parts = {
      gui,
      sounds,
      input,
      cursor,
      session,
      play,
      screens: [beltMap, ...Object.values(full), setup, alien, briefing],
      keys: (code) => {
        const top = engine.topScreen
        if (!top) input.key(code)
        else if (top.key) top.key(code)
      },
      step: () => play.step(),
      paint: (frame) => play.paint(frame),
      palette: () => play.palette(),
      pointerShape: () => play.pointerShape()
    }
    return this.parts
  }

  /** The name asked for in the page's query (?name=Ann), or 'player'. */
  static playerName (search) {
    const m = /[?&]name=([^&]*)/.exec(search || '')
    const name = m ? decodeURIComponent(m[1].replace(/\+/g, ' ')).trim().toUpperCase().slice(0, 15) : ''
    return name || 'player'
  }

  /** An event the server sent the player: a refusal, a happening to show, an intelligence report. */
  event (event) {
    const { play, gui } = this.parts
    switch (event.name) {
      case 'refused': play.refused(event.data.text); break
      case 'happening': play.effects.happen(event.data); break
      case 'report': if (gui.full.intelligence) gui.full.intelligence.answer(event.data); break
    }
  }

  async connect () {
    const browser = this.browser
    const client = this.parts.session.client
    client.onEvent = (event) => this.event(event)
    if (this.socket) {
      client.connect(this.socket)
      return
    }
    const finder = new ServerFinder({ key: 'k240-server', config: new ServerConfig({ document: browser.document, title: 'K240 server' }), suggestion: this.server })
    const { socket, address } = await finder.find()
    client.onClose = async () => {
      await finder.lost(address)
      browser.reload()
    }
    client.connect(socket)
  }
}
