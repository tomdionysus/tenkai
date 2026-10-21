// The one composition root of the page: given the engine (its pictures, scenes, input and screens), the page and
// what the AssetLoader loaded, it builds every part of the client and hands the game (src/Wreckers.ts) what its
// frame needs. Nothing here decides anything; it only says who is given what.

import { Assembly, Scene, IsometricScene, SoundManager, Trails, Sheet, Ticker } from '../../../index.ts'
import { Archive } from './Archive.ts'
import { Hud } from './Hud.ts'
import { Screens } from './Screens.ts'
import { StatBars } from './StatBars.ts'
import { CharacterView } from './CharacterView.ts'
import { OfficerSheets } from './OfficerSheets.ts'
import { SprayView } from './SprayView.ts'
import { CommanderMenu } from './CommanderMenu.ts'
import { Dossier } from './Dossier.ts'
import { BulbScreen } from './BulbScreen.ts'
import { CommanderScreen } from './CommanderScreen.ts'
import { GameSound } from './GameSound.ts'
import { Slots } from './Slots.ts'
import { FactoryScreen } from './FactoryScreen.ts'
import { TerminalScreen } from './TerminalScreen.ts'
import { PromotionLetter } from './PromotionLetter.ts'
import { Layout } from './Layout.ts'
import { GameMenu } from './GameMenu.ts'
import { Scanner } from './Scanner.ts'
import { Geometry } from '../common/Geometry.ts'
import { Station } from '../common/Station.ts'
import { ServerLink } from './ServerLink.ts'
import { SeatScreen } from './SeatScreen.ts'
import { OutsideClear } from './OutsideClear.ts'
import { ScreenFrame } from './ScreenFrame.ts'
import { FrozenTint } from './FrozenTint.ts'
import { PodHum } from './PodHum.ts'
import { GameKeys } from './GameKeys.ts'
import { Orders } from './Orders.ts'
import { PlayerView } from './PlayerView.ts'
import { StatusText } from './StatusText.ts'
import { FactoryDesk } from './FactoryDesk.ts'
import { ScreenModePort } from './ScreenModePort.ts'
import { CommanderLobby } from './CommanderLobby.ts'
import { FrontEnd } from './FrontEnd.ts'
import { PlayInput } from './PlayInput.ts'
import { SeatScreens } from './SeatScreens.ts'
import { StationEvents } from './StationEvents.ts'
import { ViewCamera } from './ViewCamera.ts'
import { StationGround } from './StationGround.ts'
import { StarField } from './StarField.ts'
import { AirlockArrows } from './AirlockArrows.ts'
import { PanelButtons } from './PanelButtons.ts'
import { ConsoleControls } from './ConsoleControls.ts'
import { Gauges } from './Gauges.ts'
import type { Page } from '../../../index.ts'
import type { Wreckers } from './Wreckers.ts'
import type { Pictures } from './Pictures.ts'
import type { Tables } from './Tables.ts'
import type { Fonts } from './Fonts.ts'
import type { FrontendPictures } from './FrontendAssets.ts'
import type { WreckersClient } from './ServerLink.ts'
import type { SeatScreenParts } from './SeatScreen.ts'
import type { TablesData } from '../common/types.ts'

/** What the assembly is given: the engine, the page and what the AssetLoader loaded. */
export interface ClientAssemblyOptions {
  game: Wreckers
  page: Page
  pictures: Pictures
  tables: Tables
  fonts: Fonts
  frontend: FrontendPictures
}

/** Every part of the client, by name. */
export interface WreckersParts {
  /** The base's game client (the link's client is the game's: `client` reads it from the link). */
  client?: WreckersClient | null
  sound: GameSound
  station: Station
  link: ServerLink
  orders: Orders
  view: PlayerView
  text: StatusText
  archive: Archive
  ticker: Ticker
  hud: Hud
  gauges: Gauges
  bulbScreen: BulbScreen
  consoleControls: ConsoleControls
  layout: Layout
  stationView: IsometricScene
  ground: StationGround
  stars: StarField
  arrows: AirlockArrows
  camera: ViewCamera
  characters: CharacterView
  spray: SprayView
  podHum: PodHum
  slots: Slots
  screens: Screens
  dossier: Dossier
  commanderMenu: CommanderMenu
  terminal: TerminalScreen
  letter: PromotionLetter
  menu: GameMenu
  scanner: Scanner
  seatScreens: SeatScreens
  factoryDesk: FactoryDesk
  factoryScreen: FactoryScreen
  playInput: PlayInput
  panelButtons: PanelButtons
  events: StationEvents
  frontEnd: FrontEnd
  keys: GameKeys
  seatScreenList: SeatScreen[]
}

/** The parts the screens over the play view are made of. */
export type SeatScreenListParts = Pick<WreckersParts, 'view' | 'panelButtons' | 'bulbScreen' | 'station' | 'consoleControls' | 'factoryScreen' | 'factoryDesk' | 'archive' | 'terminal' | 'scanner' | 'menu' | 'screens' | 'letter' | 'seatScreens' | 'orders' | 'sound' | 'frontEnd'> & { game: Wreckers }

// The HUD's droid slots, 16 by 16 each, slot 1 first
const SLOTS: [number, number][] = [[8, 136], [8, 160], [24, 176], [40, 160], [56, 176], [72, 160], [88, 176], [104, 160], [120, 176], [136, 160]]
const FRAMES = 28

export class ClientAssembly extends Assembly<WreckersClient, WreckersParts> {
  declare game: Wreckers
  declare page: Page
  declare pictures: Pictures
  declare tables: Tables
  declare fonts: Fonts
  declare frontend: FrontendPictures

  /**
   * @param parts
   * @param parts.game The engine: its assets, scenes, input, screens and pointer, and the calls the
   *   parts make back to it (wake, restart, newGame, lost, left, say, received)
   * @param parts.page
   * @param parts.pictures
   * @param parts.tables
   * @param parts.fonts
   * @param parts.frontend The front end's pictures and data
   */
  constructor ({ game, page, pictures, tables, fonts, frontend }: ClientAssemblyOptions) {
    super({ page, key: 'wreckers-server' })
    this.game = game
    this.pictures = pictures
    this.tables = tables
    this.fonts = fonts
    this.frontend = frontend
  }

  /** Every part, built and wired. */
  build (): WreckersParts {
    const game = this.game
    const page = this.page
    const pic = this.pictures
    const t = <N extends keyof TablesData>(name: N): TablesData[N] => this.tables.get(name)
    const fonts = this.fonts
    const STEP = Geometry.tickTime
    const messages = t('messages')

    // Sound: the original's effects and tunes on its four channels
    const sound = new GameSound(new SoundManager({ base: 'data/', context: game.audioContext || undefined }), t('sounds'))
    // This player's station: built from the same data and put, after each tick and each action, as the server says
    // (common/Station.ts restore). Everything the page draws or plays comes from it and from the server's events
    const station = new Station(this.tables.station)
    // The link to the server: made now (its client has no state and sends nothing until the server is found)
    const link = new ServerLink({
      tickTime: STEP,
      now: () => page.now(),
      onWelcome: (c) => game.welcomed(c),
      onTick: (c, events) => game.received(c, events)
    })
    const orders = new Orders(() => link.net)
    const view = new PlayerView(station, () => link.net)
    const text = new StatusText(messages, () => station.officers.title())

    // The status line (Tenkai's Ticker) in the large font and the HUD's red: the original's window of 128 by 7 at
    // (32, 145), a column a frame at 50 a second, each message followed by a full stop and six spaces; the archive
    // logs each message as it starts
    const archive = new Archive(fonts.pair)
    const ticker = new Ticker({
      font: fonts.large,
      window: { x: 32, y: 145, width: 128, height: 7 },
      colour: '#cc0000',
      gap: '.      ',
      onStart: (line) => archive.log(line)
    })
    const hud = new Hud({ hud: pic.element('hud'), leds: pic.element('leds'), lifeforce: pic.element('lifeforce'), scanner: pic.element('scanner') })
    const gauges = new Gauges(hud, view)
    // The console screen of the bulb being tuned, if any, and its controls
    const bulbScreen = new BulbScreen({ screens: pic.element('bulbScreens'), knobs: pic.element('bulbKnobs'), critical: pic.element('bulbCritical') }, t('bulb-screens'))
    const consoleControls = new ConsoleControls(orders)

    // The view: the pre-drawn station as a flat tile map, the officer projected over it; it fills the window, the
    // original's screen a block centred in it (src/Layout.ts)
    const layout = new Layout(Geometry.view, 3)
    const stationView = game.addScene('view', new IsometricScene({ projection: Geometry.projection }))
    // Over the view and under the HUD's frame: the Battlepod's own view while piloting
    game.addScene('mapscreen', new Scene({
      z: 0.5,
      background: (context: CanvasRenderingContext2D) => {
        if (view.me.piloting && !view.fullScreen) station.battlepod.draw(context, pic.element('battlepod'))
      }
    }))
    // The HUD's panel at the bottom of the window: the original's frame without the part round the view (and so
    // without the score box: the remake shows no score)
    const panel = Layout.panel(pic.element('hud'), page.document)
    game.addScene('hud', new Scene({
      z: 1,
      background: (context: CanvasRenderingContext2D) => {
        context.drawImage(panel.left, layout.leftX, layout.panelY)
        context.drawImage(panel.right, layout.rightX, layout.panelY)
      }
    }))
    const ground = new StationGround({
      view: stationView,
      tiles: game.getAsset('tiles'),
      map: t('map'),
      occluders: t('occluders'),
      masks: pic.element('occluders'),
      podOpen: (n) => station.officers.isOpen(n)
    })
    const stars = new StarField({ view: stationView, tiles: pic.element('tiles'), layer: ground.layer, stars: t('outside').stars, document: page.document })
    const arrows = new AirlockArrows({ view: stationView, image: game.getAsset('arrow'), places: t('outside').arrow.places })
    const camera = new ViewCamera({ view: stationView, layout, scale: () => game.scale })

    // The officer: the original's frames are drawn from their left edge, so the anchor is the bottom left. All
    // three share the frames, in their own colours (src/OfficerSheets.ts: one indexed picture, a palette each), and
    // the same frames in frozen grey, for an officer thawing out of his pod
    const officer = t('officer')
    const officerData = t('officers')
    const sheets = new OfficerSheets({ image: pic.element('officer'), data: officerData, frozen: new FrozenTint() })
    const sheetOf = (image: HTMLCanvasElement) => new Sheet({ image, tileWidth: officer.frameWidth, tileHeight: officer.frameHeight, anchor: [0, officer.frameHeight] })
    const sheet = (name: string, w: number, h: number, anchorX = 0) => new Sheet({ image: game.getAsset(name), tileWidth: w, tileHeight: h, anchor: [anchorX, h] })
    const aliens = t('aliens')
    const droidData = t('droids')
    // The characters drawn in the view: the crew, the aliens, the droids, the shots and the lift cars
    const characters = new CharacterView({
      trails: new Trails(),
      now: () => page.now(),
      // The fade from frozen grey lasts as long as the wake sound (effect 0, 3.4 s)
      thawSeconds: 3.4,
      view: stationView,
      world: station.world,
      station,
      sheets: {
        officers: officerData.colours.map((c, k) => sheetOf(sheets.sheet(k))),
        frozen: officerData.colours.map((c, k) => sheetOf(sheets.frozenSheet(k))),
        alien: sheet('aliens', aliens.frameWidth, aliens.frameHeight),
        droid: sheet('droids', 32, 32),
        shot: sheet('shots', t('shots').frameWidth, t('shots').frameHeight),
        car: sheet('cars', 32, 29),
        carRight: sheet('cars', 32, 29, -32)
      },
      frames: { officer: FRAMES, alien: aliens.frames, droid: droidData.frames },
      zombieFaces: aliens.zombieFaces
    })
    // The station's map tiles drawn into the ground, each as it changes
    station.map.listen((col, row, tile) => ground.setTile(col, row, tile))
    const spray = new SprayView(Geometry.projection, stationView)
    const podHum = new PodHum(sound)
    const slots = new Slots(pic.element('slotFaces'), [null, ...SLOTS], droidData.slots.slice(0, 10).map((s) => s.empty), page.document)

    // The map (mode 1) and droid information (mode 2) screens, drawn as the original draws them (src/Screens.ts);
    // their bars share their shown lengths with the officer dossier's (mode 9), as in the original
    const screensData = t('screens')
    const statBars = new StatBars(screensData.bars.colours)
    const screens = new Screens({
      plan: pic.element('screensMap'),
      icons: pic.element('screensIcons'),
      markers: pic.element('screensMarkers'),
      faces: pic.element('screensFaces'),
      corner: pic.element('screensCorner'),
      small: pic.element('fontSmall'),
      large: pic.element('font')
    }, screensData, {
      get speech () { return view.speech },
      texts: messages.text,
      word: (n) => view.word(n)
    }, () => view.seat.map, statBars)

    // The commander screen (mode 8) and the officer dossier (mode 9), one of the page's screens (a Tenkai Screen)
    const outsideClear = new OutsideClear({ document: page.document })
    const commanderScreen = new CommanderScreen(
      new OutsideClear({ mode: 'lines', document: page.document }).image(pic.element('commander')),
      [0, 1, 2].map((k) => pic.element('deceased' + k)),
      t('commander'))
    const dossier = new Dossier(t('dossier'), messages, statBars, outsideClear, page.document)
    const commanderMenu = new CommanderMenu({
      screen: commanderScreen,
      dossier,
      label: fonts.label,
      host: new CommanderLobby({
        view,
        ended: () => view.over || game.serverClosed,
        choose: (k) => game.wake(k),
        restart: () => game.restart()
      })
    })

    // The data terminals (mode 7) and the promotion letter (mode 10)
    const terminalData = t('terminals')
    const terminal = new TerminalScreen({ sheet: pic.element('terminals'), icons: pic.element('screensIcons') }, terminalData, { large: fonts.large }, messages)
    const letter = new PromotionLetter({ sheet: pic.element('terminals') }, terminalData, fonts.pair, messages, page.document, {
      tune: (n) => sound.playTune(n),
      back: () => game.letterRead()
    })
    // The game control menu (mode 6: the game frozen) and the long range scanner (mode 3: the station running).
    // Whether either shows is the player's screen mode, read from this page's station, set through the server
    const screenImages = {
      icons: pic.element('screensIcons'),
      small: pic.element('fontSmall'),
      large: pic.element('font'),
      corner: pic.element('screensCorner'),
      sheet: pic.element('terminals')
    }
    const mode = new ScreenModePort(view, orders)
    const menu = new GameMenu(screenImages, t('menu'), terminalData.sheet, messages, mode)
    const scanner = new Scanner(screenImages, t('scanner'), messages, mode)
    const seatScreens = new SeatScreens({ view, menu, scanner, terminal, letter, sound, orders, tickTime: STEP, onNewGame: () => game.newGame() })

    // The droid factory's desk screen, which commissions through the server
    const factoryDesk = new FactoryDesk(station.factory, () => view.seat.models, orders)
    const factoryScreen = new FactoryScreen(
      { desk: pic.element('factoryDesk'), pictures: pic.element('factoryPictures') },
      t('factory'),
      fonts.pair,
      (n) => text.screen(n),
      outsideClear,
      page.document)

    const playInput = new PlayInput({ input: game.input, orders, view, screens, factoryScreen, seatScreens, consoleControls })
    const panelButtons = new PanelButtons({ layout, slots: SLOTS, pressSlot: (n) => playInput.pressSlot(n), orders, seatScreens })
    const events = new StationEvents({
      sound,
      text,
      say: (line) => game.say(line),
      shake: (frames) => camera.shake(frames),
      terminal,
      terminalState: () => view.terminalState(),
      letter,
      factoryScreen,
      onLeft: () => game.left(),
      onLost: (kind, bulb) => game.lost(kind, bulb)
    })
    const frontEnd = new FrontEnd({ page, sound, input: game.input, assets: this.frontend, document: page.document, onEnded: () => game.restart() })
    // What the player holds, sent to the server each frame (it changes only now and then)
    const keys = new GameKeys(game.input)

    return {
      sound, station, link, orders, view, text, archive, ticker, hud, gauges, bulbScreen, consoleControls,
      layout, stationView, ground, stars, arrows, camera, characters, spray, podHum, slots, screens, dossier,
      commanderMenu, terminal, letter, menu, scanner, seatScreens, factoryDesk, factoryScreen, playInput,
      panelButtons, events, frontEnd, keys,
      seatScreenList: this.seatScreenList({ game, view, panelButtons, bulbScreen, station, consoleControls, factoryScreen, factoryDesk, archive, terminal, scanner, menu, screens, letter, seatScreens, orders, sound, frontEnd })
    }
  }

  /** The link's client: what the base finds the server for and joins through. */
  get client (): WreckersClient | null {
    return this.parts ? this.parts.link.net : null
  }

  /**
   * The server gone (stopped, or the connection lost), before the base tells the finder and reloads the page: the
   * game is over for this page and the sound stops
   */
  wire (client: WreckersClient, address: string | null): void {
    const game = this.game
    if (this.parts) this.parts.link.address = address
    const lost = client.onClose
    client.onClose = async (event) => {
      if (game.serverClosed) return
      game.serverClosed = true
      if (game.sound) game.sound.silence()
      if (lost) await lost(event)
    }
  }

  /**
   * The screens over the play view as the page's screens (src/SeatScreen.ts), bottom first as they are drawn: a
   * console and the factory desk (under the HUD), a data terminal, the archive, the scanner, the menu, the map and
   * information screens, the promotion letter (which takes every click and reads its own keys). The game goes on
   * under all of them; none shows with the commander screen, which is shown alone.
   */
  seatScreenList ({ game, view, panelButtons, bulbScreen, station, consoleControls, factoryScreen, factoryDesk, archive, terminal, scanner, menu, screens, letter, seatScreens, orders, sound, frontEnd }: SeatScreenListParts): SeatScreen[] {
    const onPanel = (x: number, y: number) => panelButtons.onPanel(x, y)
    // Each over the live game in a frame (src/ScreenFrame.ts); most cover the original's view, the factory desk and
    // the letter the box round their picture
    const frame = new ScreenFrame()
    const whole = () => Geometry.view
    const seat = (parts: Omit<SeatScreenParts, 'onPanel'>) => new SeatScreen(Object.assign({ frame, bounds: whole }, parts, { onPanel, shown: () => !game.commanderOpen && parts.shown() }))
    return [
      seat({
        under: true,
        shown: () => !!view.console,
        draw: (context) => {
          const bulb = view.console
          if (bulb) bulbScreen.draw(context, bulb, station.bulbs.ticks)
        },
        hotspots: consoleControls.hotspots()
      }),
      seat({
        under: true,
        shown: () => view.factoryOpen,
        bounds: () => factoryScreen.bounds(station.factory),
        draw: (context) => factoryScreen.draw(context, station.factory, view.seat.models, archive.frame),
        hotspots: factoryScreen.hotspots(factoryDesk, () => orders.key('quit'))
      }),
      seat({
        shown: () => view.terminalOpen,
        draw: (context) => {
          // Opened between ticks: its state at once, so the first frame has it
          if (!terminal.state) terminal.update(view.terminalState(), false)
          terminal.draw(context)
        },
        hotspots: terminal.hotspots(() => {
          sound.effect(0x29, 1)
          orders.key('quit')
        })
      }),
      seat({
        shown: () => view.archiveOpen,
        draw: (context) => archive.draw(context)
      }),
      seat({
        shown: () => scanner.showing,
        draw: (context) => scanner.draw(context),
        click: (x, y) => seatScreens.click(scanner.click(x, y))
      }),
      seat({
        shown: () => menu.showing,
        draw: (context) => menu.draw(context),
        click: (x, y) => seatScreens.click(menu.click(x, y))
      }),
      seat({
        shown: () => screens.open,
        // View Droid is the station view itself, with the map's icons over it: no frame
        bounds: () => screens.view ? null : Geometry.view,
        draw: (context) => screens.draw(context),
        click: (x, y) => {
          const action = screens.click(x, y)
          if (action) orders.act(action)
        }
      }),
      seat({
        every: true,
        shown: () => !frontEnd.showing && !letter.done,
        bounds: () => letter.bounds,
        draw: (context) => letter.draw(context),
        click: () => letter.input('click'),
        // Its keys: Space, Q (and Escape) and the fire keys, the first pressed
        update: (dt, input) => {
          const key = [['space', 'space'], ['quit', 'q'], ['fire', 'fire']].find(([name]) => input.pressed(name))
          if (key) letter.input(key[1])
        }
      })
    ]
  }
}
