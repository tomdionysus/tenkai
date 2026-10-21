// The one place the client is built (03j's composition root): the assets loaded by role (AssetLoader), the ports
// made (a Tenkai Page, the GameClient made before the page connects with Battle reading through it and Orders
// sending through it, Interaction), every
// part built with the collaborators it is given, each only the pictures, tables and texts it uses, the engine's
// scenes added, and the server found and joined with its client's callbacks wired to the parts. Nothing else makes
// a collaborator: a part makes only its own value objects.

import { Assembly, GameClient, IndexedTileMap, Shake } from '../../../index.ts'
import { LandscapeTypes } from '../common/LandscapeTypes.ts'
import { AssetLoader } from './AssetLoader.ts'
import { Layout } from './Layout.ts'
import { Display } from './Display.ts'
import { Battle } from './Battle.ts'
import { Orders } from './Orders.ts'
import { OrderFeedback } from './OrderFeedback.ts'
import { Interaction } from './Interaction.ts'
import { Selection } from './Selection.ts'
import { HouseColours } from './HouseColours.ts'
import { ScreenFrame } from './ScreenFrame.ts'
import { MapCanvases } from './MapCanvases.ts'
import { MapView } from './MapView.ts'
import { MapMarks } from './MapMarks.ts'
import { StructureSprites } from './StructureSprites.ts'
import { UnitSprites } from './UnitSprites.ts'
import { UnitFacings } from './UnitFacings.ts'
import { UnitLooks } from './UnitLooks.ts'
import { GameSounds } from './GameSounds.ts'
import { TopBar } from './TopBar.ts'
import { Widgets } from './Widgets.ts'
import { PanelArt } from './PanelArt.ts'
import { GroupPicture } from './GroupPicture.ts'
import { PanelButtons } from './PanelButtons.ts'
import { PanelPainter } from './PanelPainter.ts'
import { PlacingPanel } from './PlacingPanel.ts'
import { InfoPanel } from './InfoPanel.ts'
import { PalacePanel } from './PalacePanel.ts'
import { StarportPanel } from './StarportPanel.ts'
import { ProductionPanel } from './ProductionPanel.ts'
import { RadarStatic } from './RadarStatic.ts'
import { Radar } from './Radar.ts'
import { Explosions } from './Explosions.ts'
import { FactoryWindow } from './FactoryWindow.ts'
import { FactoryOffer } from './FactoryOffer.ts'
import { HoldPolicy } from './HoldPolicy.ts'
import { HintBox } from './HintBox.ts'
import { WindowArt } from './WindowArt.ts'
import { SaveLoadScreen } from './SaveLoadScreen.ts'
import { OptionsScreen } from './OptionsScreen.ts'
import { GameControlsScreen } from './GameControlsScreen.ts'
import { MentatHelpScreen } from './MentatHelpScreen.ts'
import { Deaths } from './Deaths.ts'
import { Announcer } from './Announcer.ts'
import { HintPolicy } from './HintPolicy.ts'
import { BattleEvents } from './BattleEvents.ts'
import { Keyboard } from './Keyboard.ts'
import { MapStage } from './MapStage.ts'
import { PlacingMarks } from './PlacingMarks.ts'
import { PlayInput } from './PlayInput.ts'
import { PlayScreen } from './PlayScreen.ts'
import { HouseScreen } from './HouseScreen.ts'
import { MentatScreen } from './MentatScreen.ts'
import { MapScreen } from './MapScreen.ts'
import { CampaignView } from './CampaignView.ts'
import type { AssemblyParts, GameEvent, Page } from '../../../index.ts'
import type { DuneGameClient } from './Battle.ts'
import type { DuneClient } from './DuneClient.ts'
import type { ScreenPalettes } from './ModalScreen.ts'

/** What the page is made of, as {@link ClientAssembly#build} returns it. */
export interface ClientParts extends AssemblyParts<DuneGameClient> {
  layout: Layout
  display: Display
  client: DuneGameClient
  battle: Battle
  play: PlayScreen
  input: PlayInput
  events: BattleEvents
  campaign: CampaignView
  palettes: ScreenPalettes
}

/** The options of a {@link ClientAssembly}. */
export interface ClientAssemblyOptions {
  browser: Page
  server: string
}

export class ClientAssembly extends Assembly<DuneGameClient, ClientParts> {
  declare browser: Page

  /**
   * @param options
   * @param options.browser The page's globals
   * @param options.server The server's suggested address, when none is remembered
   */
  constructor ({ browser, server }: ClientAssemblyOptions) {
    super({ page: browser, server, key: 'dune2-server', title: 'Dune II server' })
    this.browser = browser
  }

  // The screen shake, a GUI tick a step: the PC's pattern (Explosion_Func_ScreenShake: two frames still, two a row up)
  // stronger here: two rows up, three times (the Amiga's own pattern is not checked)
  static get SHAKE (): [number, number][] { return [[0, 0], [0, 0], [0, -2], [0, -2], [0, 0], [0, 0], [0, -2], [0, -2], [0, 0], [0, 0], [0, -2], [0, -2]] }
  static get MAP_SIZE () { return 64 }

  /**
   * Everything the page is made of, loaded and built for the engine: { layout, display, client, battle, play,
   * input, events, campaign, palettes }.
   * @param engine
   */
  async build (engine: DuneClient): Promise<ClientParts> {
    const browser = this.browser
    const { pictures, tables, strings, campaign: art, factory: factoryArt, store } = await new AssetLoader({ browser }).load()
    const { sprites, tiles, font, messageFont, palette } = pictures
    const { units, structures, iconMap } = tables
    const dune = strings.dune
    const layout = new Layout()
    const display = new Display({ page: browser, changed: () => engine.fit() })
    const client: DuneGameClient = new GameClient({ name: 'player', tickTime: 1 / 20 })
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
    let controls: GameControlsScreen | null = null
    const options = new OptionsScreen({ engine, layout, strings: dune, orders, palettes, battle, policy, art: windowArt, saveLoad: (saving) => saveLoad.open(saving), controls: () => (controls as GameControlsScreen).show() })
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

  /** The client's callbacks wired to the play screen and its events before it joins */
  wire (client: DuneGameClient): void {
    // Wired once built
    const { play, events } = this.parts as ClientParts
    client.onWelcome = () => play.welcome()
    client.onTick = () => play.tick()
    client.onEvent = (event: GameEvent) => events.event(event)
  }
}
