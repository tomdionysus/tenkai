// The one place the client is built: the assets loaded, the GameClient made before the server is found (the
// session reads and sends through it), every part given what it uses, the full screens and windows made, the
// server found and joined with the client's callbacks wired to the parts.

import { Assembly, GameClient, Cursor } from '../../../index.ts'
import { AssetLoader } from './AssetLoader.ts'
import { Session } from './Session.ts'
import { Gui } from './Gui.ts'
import { TextPainter } from './TextPainter.ts'
import { TextBlock } from './TextBlock.ts'
import { WindowArt } from './WindowArt.ts'
import { AsteroidPainter } from './AsteroidPainter.ts'
import { MainView } from './MainView.ts'
import { PlayScreen } from './PlayScreen.ts'
import { Effects } from './Effects.ts'
import { PlayInput } from './PlayInput.ts'
import { Commands } from './Commands.ts'
import { PopupMenu } from './PopupMenu.ts'
import { MessageWindow } from './MessageWindow.ts'
import { Windows } from './Windows.ts'
import { WINDOWS } from './windows/index.ts'
import { SetupScreen } from './SetupScreen.ts'
import { AlienChoiceScreen } from './AlienChoiceScreen.ts'
import { BriefingScreen } from './BriefingScreen.ts'
import { BeltMap } from './BeltMap.ts'
import { SoundPlayer } from './SoundPlayer.ts'
import { FULL_SCREENS } from './screens/index.ts'
import type { AssemblyParts, ClientSocket, GameEngine, GameEvent, IndexedSurface, Page, Palette, Screen } from '../../../index.ts'
import type { K240Event, K240View, Order } from '../common/types.ts'
import type { AssetFiles } from './AssetLoader.ts'
import type { FullScreens } from './Gui.ts'
import type { K240GameClient } from './Session.ts'

/** The options of a {@link ClientAssembly}. */
export interface ClientAssemblyOptions {
  browser: Page
  server: string | null
  files?: AssetFiles | null
  socket?: ClientSocket | null
}

/** The parts the assembly builds, as the engine uses them. */
export interface K240Parts extends AssemblyParts<K240GameClient> {
  gui: Gui
  sounds: SoundPlayer
  input: PlayInput
  cursor: Cursor
  session: Session
  play: PlayScreen
  screens: Screen[]
  keys: (code: string) => void
  step: () => void
  paint: (frame: IndexedSurface) => void
  palette: () => Palette
  pointerShape: () => number
}

export class ClientAssembly extends Assembly<K240GameClient, K240Parts> {
  declare browser: Page
  declare files: AssetFiles | null

  /**
   * @param options
   * @param options.browser
   * @param options.server The server's suggested address
   * @param options.files Where the assets are read (default the page's server)
   * @param options.socket A connection to the server made already (the checks' LocalSocket; default the
   *   server found from the page)
   */
  constructor ({ browser, server, files = null, socket = null }: ClientAssemblyOptions) {
    super({ page: browser, server, socket, key: 'k240-server', title: 'K240 server' })
    this.browser = browser
    this.files = files
  }

  async build (engine: GameEngine): Promise<K240Parts> {
    const assets = await new AssetLoader({ files: this.files || AssetLoader.browserFiles(this.browser) }).load()
    // The player's name (?name=, else 'player'): a seat in the belt is taken back under it
    const client = new GameClient<K240View, object, object, Order>({ name: ClientAssembly.playerName(this.browser.search), tickTime: 1 / 25 })
    const session = new Session({ client })
    const text = new TextPainter({ fonts: assets.fonts, texts: assets.texts })
    const art = new WindowArt({ pictures: assets.pictures, layout: assets.layout })
    const sounds = new SoundPlayer({ engine, table: assets.sounds })
    const gui = new Gui({ engine, session, assets, art, text, sounds, page: this.browser })
    gui.blocks = new TextBlock({ blocks: assets.layout.textBlocks, text })
    const view = PlayScreen.start(assets.layout)
    gui.view = view
    const windows = new Windows({ gui, makers: WINDOWS })
    gui.windows = windows
    const full: FullScreens = {}
    // Each screen made under its own name
    for (const [name, Make] of Object.entries(FULL_SCREENS)) (full as Record<string, Screen>)[name] = new Make({ gui })
    gui.full = full
    // Made below, before any menu's command runs
    let commands: Commands
    const menus: Record<string, PopupMenu> = {}
    const menu = (name: string): void => {
      if (!menus[name]) menus[name] = new PopupMenu({ gui, menu: name, command: (icon) => commands.run(icon) })
      menus[name].show()
    }
    const beltMap = new BeltMap({ gui, view, menu: () => menu('beltMap') })
    gui.picker = beltMap
    const setup = new SetupScreen({ gui, alien: () => alien.open(), saves: (saving: boolean) => windows.open('saves', { saving }) })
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
      // The three pointers are in every export of the pictures
      const p = assets.pictures.get(name)!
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
      keys: (code: string) => {
        const top = engine.topScreen
        if (!top) input.key(code)
        else if (ClientAssembly.takesCodes(top)) top.key(code)
      },
      step: () => play.step(),
      paint: (frame: IndexedSurface) => play.paint(frame),
      palette: () => play.palette(),
      pointerShape: () => play.pointerShape()
    }
    return this.parts
  }

  /** Whether a screen takes keys: the page's screens that do take a key's code (SavesScreen) as well as the event. */
  static takesCodes (screen: Screen): screen is Screen & { key (code: string): unknown } {
    return !!screen.key
  }

  /** The name asked for in the page's query (?name=Ann), or 'player'. */
  static playerName (search: string | null | undefined): string {
    const m = /[?&]name=([^&]*)/.exec(search || '')
    const name = m ? decodeURIComponent(m[1].replace(/\+/g, ' ')).trim().toUpperCase().slice(0, 15) : ''
    return name || 'player'
  }

  /** An event the server sent the player: a refusal, a happening to show, an intelligence report. */
  event (gameEvent: GameEvent): void {
    // The parts are built before the client joins; every event the server sends is a K240Event
    const { play, gui } = this.parts!
    const event = gameEvent as K240Event
    switch (event.name) {
      case 'refused': play.refused(event.data.text); break
      case 'happening': play.effects.happen(event.data); break
      case 'report': if (gui.full.intelligence) gui.full.intelligence.answer(event.data); break
    }
  }

  /** The client lives in the session */
  get client (): K240GameClient | null { return this.parts ? this.parts.session.client : null }

  wire (client: K240GameClient): void {
    client.onEvent = (event) => this.event(event)
  }
}
