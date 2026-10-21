// The one place the client is built (03j's composition root): the assets loaded by role (AssetLoader), the ports
// made (a Tenkai Page, the GameClient made before the page connects with Battle reading through it and Orders
// sending through it, Interaction), every
// part built with the collaborators it is given, each only the pictures, tables and texts it uses, the engine's
// scenes added, and the server found and joined with its client's callbacks wired to the parts. Nothing else makes
// a collaborator: a part makes only its own value objects.

import { GameClient, ServerFinder, ServerConfig, IndexedTileMap, Shake } from '../../../index.js'
import { LandscapeTypes } from '../common/LandscapeTypes.js'
import { AssetLoader } from './AssetLoader.js'
import { Layout } from './Layout.js'
import { Display } from './Display.js'
import { Battle } from './Battle.js'
import { Orders } from './Orders.js'
import { OrderFeedback } from './OrderFeedback.js'
import { Interaction } from './Interaction.js'
import { Selection } from './Selection.js'
import { HouseColours } from './HouseColours.js'
import { ScreenFrame } from './ScreenFrame.js'
import { MapCanvases } from './MapCanvases.js'
import { MapView } from './MapView.js'
import { MapMarks } from './MapMarks.js'
import { StructureSprites } from './StructureSprites.js'
import { UnitSprites } from './UnitSprites.js'
import { UnitFacings } from './UnitFacings.js'
import { UnitLooks } from './UnitLooks.js'
import { GameSounds } from './GameSounds.js'
import { TopBar } from './TopBar.js'
import { Widgets } from './Widgets.js'
import { PanelArt } from './PanelArt.js'
import { GroupPicture } from './GroupPicture.js'
import { PanelButtons } from './PanelButtons.js'
import { PanelPainter } from './PanelPainter.js'
import { PlacingPanel } from './PlacingPanel.js'
import { InfoPanel } from './InfoPanel.js'
import { PalacePanel } from './PalacePanel.js'
import { StarportPanel } from './StarportPanel.js'
import { ProductionPanel } from './ProductionPanel.js'
import { RadarStatic } from './RadarStatic.js'
import { Radar } from './Radar.js'
import { Explosions } from './Explosions.js'
import { FactoryWindow } from './FactoryWindow.js'
import { FactoryOffer } from './FactoryOffer.js'
import { HoldPolicy } from './HoldPolicy.js'
import { HintBox } from './HintBox.js'
import { WindowArt } from './WindowArt.js'
import { SaveLoadScreen } from './SaveLoadScreen.js'
import { OptionsScreen } from './OptionsScreen.js'
import { GameControlsScreen } from './GameControlsScreen.js'
import { MentatHelpScreen } from './MentatHelpScreen.js'
import { Deaths } from './Deaths.js'
import { Announcer } from './Announcer.js'
import { HintPolicy } from './HintPolicy.js'
import { BattleEvents } from './BattleEvents.js'
import { Keyboard } from './Keyboard.js'
import { MapStage } from './MapStage.js'
import { PlacingMarks } from './PlacingMarks.js'
import { PlayInput } from './PlayInput.js'
import { PlayScreen } from './PlayScreen.js'
import { HouseScreen } from './HouseScreen.js'
import { MentatScreen } from './MentatScreen.js'
import { MapScreen } from './MapScreen.js'
import { CampaignView } from './CampaignView.js'

export class ClientAssembly {
  /**
   * @param {object} options
   * @param {Page} options.browser The page's globals
   * @param {string} options.server The server's suggested address, when none is remembered
   */
  constructor ({ browser, server }) {
    this.browser = browser
    this.server = server
    this.parts = null
  }

  // The screen shake, a GUI tick a step: the PC's pattern (Explosion_Func_ScreenShake: two frames still, two a row up)
  // made stronger at the user's word (2026-10-13): two rows up, three times (the Amiga's own not checked yet)
  static get SHAKE () { return [[0, 0], [0, 0], [0, -2], [0, -2], [0, 0], [0, 0], [0, -2], [0, -2], [0, 0], [0, 0], [0, -2], [0, -2]] }
  static get MAP_SIZE () { return 64 }

  /**
   * Everything the page is made of, loaded and built for the engine: { layout, display, client, battle, play,
   * input, events, campaign, palettes }.
   * @param {DuneClient} engine
   */
  async build (engine) {
    const browser = this.browser
    const { pictures, tables, strings, campaign: art, factory: factoryArt, store } = await new AssetLoader({ browser }).load()
    const { sprites, tiles, font, messageFont, palette } = pictures
    const { units, structures, iconMap } = tables
    const dune = strings.dune
    const layout = new Layout()
    const display = new Display({ window: browser.window, changed: () => engine.fit() })
    const client = new GameClient({ name: 'player', tickTime: 1 / 20 })
    const battle = new Battle({ client })
    const interaction = new Interaction()
    const selection = new Selection()
    const colours = new HouseColours()
    // The play screen as shown: the copper's palette for each band of lines (the top bar's own, then the game's)
    const [bar, ...below] = pictures.screenPalettes
    const palettes = { palette: bar.palette, regions: below }
    const mapPalette = below[below.length - 1].palette
    const T = MapCanvases.TILE
    const N = ClientAssembly.MAP_SIZE
    const map = new IndexedTileMap({ sheet: tiles, columns: N, rows: N, tileWidth: T, tileHeight: T, window: layout.map })
    const frame = new ScreenFrame({ layout, pictures: pictures.frames })
    const canvases = new MapCanvases({ sprites, tiles, iconMap, palette: mapPalette })
    const shake = new Shake({ pattern: ClientAssembly.SHAKE })
    const mapView = new MapView({ canvases, view: map, shake })
    engine.addScene('map', mapView.scene)
    const things = mapView.things
    const marks = new MapMarks({ palette: mapPalette })
    const facings = new UnitFacings()
    const structureSprites = new StructureSprites({ structures, iconMap, canvases, colours, scene: things, facings })
    const unitSprites = new UnitSprites({ units, canvases, colours, scene: things, looks: new UnitLooks({ facings, worm: colours.worm }) })
    const sounds = new GameSounds({ engine, table: tables.sounds })
    const orders = new Orders({ client, feedback: new OrderFeedback({ sounds, units: unitSprites, actions: tables.actions, battle }) })
    const top = new TopBar({ layout, sprites, messageFont })
    const widgets = new Widgets({ table: tables.widgets, layout })
    const factory = new FactoryWindow({
      engine,
      layout,
      orders,
      palettes,
      offer: new FactoryOffer({ structures, units, battle, slots: factoryArt.layout.strip.slots }),
      counter: top.counter,
      art: factoryArt,
      messageFont,
      sprites,
      strings: dune,
      store
    })
    const policy = new HoldPolicy({ battle })
    const panelArt = new PanelArt({ font })
    const buttons = new PanelButtons({ widgets, selection, orders, interaction, battle, factory, units, structures, actions: tables.actions, strings: dune })
    const panel = new PanelPainter({
      widgets,
      art: panelArt,
      buttons,
      interaction,
      battle,
      colours,
      group: new GroupPicture({ sprites, units }),
      sprites,
      units,
      structures,
      strings: dune,
      placing: new PlacingPanel({ widgets, art: panelArt, buttons, sprites, structures, strings: dune }),
      info: new InfoPanel({ widgets, art: panelArt, battle, structures, strings: dune }),
      palace: new PalacePanel({ widgets, art: panelArt, battle, sprites, houses: tables.houses, strings: dune }),
      starport: new StarportPanel({ widgets, art: panelArt, strings: dune }),
      production: new ProductionPanel({ widgets, art: panelArt, buttons, sprites, strings: dune })
    })
    const radar = new Radar({
      landscape: tables.landscape,
      sprites,
      colours,
      layout,
      static: new RadarStatic({ frames: pictures.radarStatic, sounds }),
      types: new LandscapeTypes({ iconMap }),
      browser
    })
    const explosions = new Explosions({ explosions: tables.explosions, units, canvases, scene: things, sounds, battle, shake, facings })
    const hint = new HintBox({ engine, layout, orders, palettes, messageFont, sprites })
    const windowArt = new WindowArt({ font: messageFont })
    const saveLoad = new SaveLoadScreen({ engine, layout, strings: dune, orders, palettes, battle, policy, browser, art: windowArt })
    // The Options window and Game controls open each other: the one built second is reached through a function
    let controls = null
    const options = new OptionsScreen({ engine, layout, strings: dune, orders, palettes, battle, policy, art: windowArt, saveLoad: (saving) => saveLoad.open(saving), controls: () => controls.show() })
    controls = new GameControlsScreen({ engine, layout, strings: dune, orders, palettes, policy, display, art: windowArt, back: () => options.show() })
    const mentat = new MentatHelpScreen({
      engine,
      layout,
      orders,
      policy,
      browser,
      palette,
      mentats: art.mentats,
      buttons: art.mentatButtons,
      font,
      messageFont,
      strings: dune,
      texts: strings.texts,
      topics: strings.topics,
      store
    })
    const hints = new HintPolicy({ hint, orders, battle, structures, messages: strings.messages })
    const announcer = new Announcer({ top, battle, units, strings: dune })
    const deaths = new Deaths({ explosions, sounds, battle, units, structures })
    const events = new BattleEvents({ top, hint, hints, sounds, radar, unitSprites, explosions, deaths, announcer, selection, interaction, orders, battle, strings: dune, messages: strings.messages })
    const stage = new MapStage({ mapView, structureSprites, unitSprites, explosions, battle })
    mapView.decorate(new PlacingMarks({ marks, interaction, selection, battle, unitSprites, mapView, map, pointer: engine, structures }))
    const input = new PlayInput({ game: engine, layout, map, mapView, radar, widgets, buttons, battle, orders, interaction, selection, hints, announcer, sounds, options, mentat, unitSprites, structures })
    const play = new PlayScreen({
      game: engine,
      layout,
      display,
      battle,
      interaction,
      selection,
      map,
      mapView,
      stage,
      frame,
      shake,
      top,
      panel,
      radar,
      factory,
      hints,
      keyboard: new Keyboard({ map, buttons })
    })
    const campaign = new CampaignView({
      texts: strings.texts,
      orders,
      houses: new HouseScreen({ engine, layout, orders, herald: art.herald }),
      mentat: new MentatScreen({ engine, layout, orders, browser, palette, mentats: art.mentats, buttons: art.mentatButtons, misc: art.misc, messageFont, store }),
      map: new MapScreen({ engine, layout, orders, palette, art: art.map, regions: strings.regions, strings: dune, messageFont })
    })
    this.parts = { layout, display, client, battle, play, input, events, campaign, palettes }
    return this.parts
  }

  /** The server found (ServerFinder) and joined: the client's callbacks wired to the play screen and its events. */
  async connect () {
    const browser = this.browser
    const { client, play, events } = this.parts
    const finder = new ServerFinder({ key: 'dune2-server', config: new ServerConfig({ document: browser.document, title: 'Dune II server' }), suggestion: this.server })
    const { socket, address } = await finder.find()
    client.onWelcome = () => play.welcome()
    client.onTick = () => play.tick()
    client.onEvent = (event) => events.event(event)
    client.onClose = async () => {
      await finder.lost(address)
      browser.reload()
    }
    client.connect(socket)
  }
}
