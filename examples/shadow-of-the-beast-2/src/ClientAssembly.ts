// The one composition root: given the engine and the page, it loads the data, builds every part and says who is
// given what. Nothing here decides anything.

import { Assembly, IndexedFont, IndexedScene, IndexedSheet, IndexedSurface, SoundManager } from '../../../index.ts'
import type { AssemblyParts } from '../../../lib/Assembly.ts'
import type GameClient from '../../../lib/GameClient.ts'
import type Page from '../../../lib/Page.ts'
import { Arms } from './Arms.ts'
import type { Beast } from './Beast.ts'
import { Copper } from './Copper.ts'
import { Creatures } from './Creatures.ts'
import { Kinds } from './creatures/Kinds.ts'
import { Flow } from './Flow.ts'
import type { Picture } from './Flow.ts'
import { PictureMode } from './PictureMode.ts'
import { IntroMode } from './IntroMode.ts'
import { TitleMode } from './TitleMode.ts'
import { Pictures } from './Pictures.ts'
import { Foreground } from './Foreground.ts'
import { Ground } from './Ground.ts'
import type { Side } from './Ground.ts'
import { Hero } from './Hero.ts'
import { Landscape } from './Landscape.ts'
import { Mace } from './Mace.ts'
import { Panel } from './Panel.ts'
import { ObjectRoutines } from './ObjectRoutines.ts'
import { Place } from './Place.ts'
import { Ram } from './Ram.ts'
import { RamWorld } from './RamWorld.ts'
import { Routines } from './Routines.ts'
import { Sounds } from './Sounds.ts'
import { SpriteObject } from './SpriteObject.ts'
import { Soundtrack } from './Soundtrack.ts'
import { TextStrip } from './TextStrip.ts'
import { Talk } from './Talk.ts'
import { TalkRoutines } from './TalkRoutines.ts'
import { PlayMode } from './PlayMode.ts'
import type { AtlasData, CreaturesData, FontData, MissilesData, ObjectsData, GroundData, MapData, PanelData, PicturesData, PlaceCreatures, PlaceData, PlacesData, ScreenData, SoundsData } from './types.ts'

/** Every part, built and wired. */
export interface BeastParts extends AssemblyParts {
  display: IndexedScene
  flow: Flow
  sounds: Sounds
}

export class ClientAssembly extends Assembly<GameClient, BeastParts> {
  /** Where the original keeps the map, and where a new game's variables go */
  static readonly MAP = 0x4d800
  static readonly START = 0x2a8
  /** The message a new game shows ("THE LAND OF KARAMOON") */
  static readonly FIRST_MESSAGE = 0x26d8
  /** Play's window's width */
  static readonly PLAY_WIDTH = 288
  /** Where the play program is */
  static readonly PROGRAM = 0x256
  /** What a new game clears ($1D48), and the items' definitions it copies into the game's object table */
  static readonly CLEARED = [0x43c, 0xbb2]
  static readonly ITEMS = 0x44b80
  static readonly ITEM_TABLE = 0x44680
  static readonly ITEM_ENTRIES = 20
  /** The tune playing, as the original notes it */
  static readonly TUNE = 0xbc0

  declare engine: Beast
  /** The page the data is fetched from */
  declare site: Page

  constructor ({ engine, page }: { engine: Beast, page: Page }) {
    super({ page })
    this.engine = engine
    this.site = page
  }

  /** The text strip's font: one layer of bits, every glyph 8 wide. */
  static font (data: FontData): IndexedFont {
    const characters: Record<string, number> = {}
    data.glyphs.forEach((_, g) => { characters[String.fromCharCode(data.first + g)] = g })
    return new IndexedFont({ characters, widths: data.glyphs.map(() => 8), layers: { 1: data.glyphs }, height: data.height })
  }

  /** Every part, once the data is loaded. */
  async build (): Promise<BeastParts> {
    const engine = this.engine
    const page = this.site
    const pictures = new Pictures(page)
    const [world, soundsData, creaturesData, objectsData, missiles, missilePicture, heroSheet, deathSheet, layout, fontData, flask, icons, arrow, macePicture, maceAtlas] = await Promise.all([
      page.json('data/places.json') as Promise<PlacesData>,
      page.json('data/sound/sounds.json') as Promise<SoundsData>,
      page.json('data/creatures.json') as Promise<CreaturesData>,
      page.json('data/objects.json') as Promise<ObjectsData>,
      page.json('data/missiles.json') as Promise<MissilesData>,
      pictures.surface('data/missiles.png'),
      pictures.surface('data/hero.png'),
      pictures.surface('data/death.png'),
      page.json('data/panel/panel.json') as Promise<PanelData>,
      page.json('data/font.json') as Promise<FontData>,
      pictures.surface('data/panel/flask.png'),
      pictures.surface('data/panel/items.png'),
      pictures.surface('data/panel/arrow.png'),
      pictures.surface('data/mace.png'),
      page.json('data/mace.json') as Promise<AtlasData>
    ])
    // The hero stands where the original keeps him: the ground felt 144 pixels from the window's left, his feet on
    // its line 128
    const heroOnScreen = { x: world.frame.hero[0], y: world.frame.hero[1] }
    const folders = await this.folders(pictures, world.places)
    const [creaturePictures, placeCreatures, regions, objectPictures, common, variables, fullPictures, titlePieces, program, introStage, introSecond] = await Promise.all([
      this.creaturePictures(pictures, creaturesData),
      this.placeCreatures(creaturesData),
      this.regions(creaturesData),
      this.objectPictures(pictures, objectsData),
      page.bytes('data/objects/common.bin'),
      page.bytes('data/start.bin'),
      this.fullPictures(pictures),
      page.bytes('data/pictures/title-pieces.bin'),
      page.bytes('data/program.bin'),
      page.bytes('data/intro/stage.bin'),
      page.bytes('data/intro/part2.bin')
    ])
    // The sound, through the audio the start screen unlocked; none with ?nosound in the page's address
    const quiet = /[?&]nosound\b/.test(page.window.location.search)
    const manager = quiet ? null : new SoundManager({ base: 'data/sound/', context: engine.audioContext ?? undefined })
    const sounds = new Sounds({ manager, data: soundsData })
    const soundtrack = new Soundtrack(sounds)
    // The original's low memory, which the creatures of every place live in
    const ram = new Ram()
    // The play program, where it keeps its messages and tables
    ram.load(ClientAssembly.PROGRAM, program)
    ram.setL(Creatures.SEED, Creatures.FIRST_SEED)
    ram.load(objectsData.common[0], common)
    const places = new Map<string, Place>()
    // The play the creatures raise the camera in
    let play: PlayMode | null = null
    for (const data of world.places) {
      const folder = folders.get(data.folder)!
      // The invisible walls, from the camera's values to the hero's place
      const limits: Partial<Record<Side, { x: number, y: [number, number] }>> = {}
      for (const side of ['left', 'right'] as const) {
        const limit = data.limits?.[side]
        if (limit) limits[side] = { x: limit.x - data.screenLeft + heroOnScreen.x, y: [limit.y[0] - data.screenTop + heroOnScreen.y, limit.y[1] - data.screenTop + heroOnScreen.y] }
      }
      const ground = new Ground({ foreground: folder.foreground, data: folder.ground, limits })
      const landscape = folder.landscape && data.mode >= 0
        ? new Landscape({ picture: folder.landscape, speed: folder.screen.landscape.speed, phase: folder.screen.landscape.phase })
        : null
      const copper = new Copper({ screen: folder.screen, textRows: layout.text.rows, textHeight: fontData.height, ram })
      const map = folder.foreground.map
      // A byte of the original's map (at $4D800, 32 to a column) is a tile of the place's map
      const setMap = (address: number, tile: number): void => {
        map.tiles[address - ClientAssembly.MAP] = tile
        ram.setB(address, tile)
      }
      const objects = objectsData.places[data.name]
      const object = objects
        ? new SpriteObject({
          ram,
          commands: objectsData.commands,
          data: objects,
          sheet: IndexedSheet.atlas(objectPictures.get(data.name)!, Object.values(objects.frames)),
          world: { picked: () => sounds.effect('item'), hit: () => sounds.effect('hit') },
          routines: ObjectRoutines.of(data.name),
          map: { setMap }
        })
        : null
      // What the creatures reach outside their slots: the map, the ground, the tune, the sprite object, the camera
      const outside = {
        setMap,
        tile: (address: number) => map.tiles[address - ClientAssembly.MAP] ?? 0,
        setHeight: (address: number, height: number) => ground.setHeight(address, height),
        tune: (n: number) => {
          // The tune noted where the original notes it, and asked for
          ram.setB(ClientAssembly.TUNE, n)
          soundtrack.request(data.name, n)
        },
        object: (definition: number, x: number, y: number) => object?.start(definition, x, y),
        raise: (lines: number) => play?.raise(lines)
      }
      const own = creaturesData.places[data.name]
      const creatures = own
        ? new Creatures({
          ram,
          commands: creaturesData.commands,
          data: placeCreatures.get(data.name)!,
          legacy: own,
          region: regions.get(data.name)!,
          sheet: IndexedSheet.atlas(creaturePictures.get(data.name)!, Object.values(placeCreatures.get(data.name)!.frames)),
          routines: Routines.of(data.name),
          kinds: Kinds.of(data.name),
          world: new RamWorld(ram, { ...outside, random: () => places.get(data.name)!.creatures!.random(), things: placeCreatures.get(data.name)!.things }),
          routineWorld: outside
        })
        : null
      places.set(data.name, new Place({ data, foreground: folder.foreground, ground, copper, landscape, heroBehind: folder.screen.heroBehind, creatures, object }))
    }
    const start = places.get(world.start)!
    // The screen: one picture of the Amiga's colour numbers, shown through the place's palettes by row
    // The screen (320 wide, the intro's and the pictures'), and play's window in it (288 wide)
    const frame = new IndexedSurface({ width: engine.width, height: engine.height })
    const window = new IndexedSurface({ width: ClientAssembly.PLAY_WIDTH, height: engine.height })
    const display = engine.addScene('display', new IndexedScene({ surface: frame, palette: start.copper.palette(start.copper.data.rows[0][1]) }))
    const font = ClientAssembly.font(fontData)
    const panel = new Panel({ layout, flask, icons: IndexedSheet.grid(icons, Panel.ICON_W, Panel.ICON_H), arrow })
    const mace = new Mace({ sheet: IndexedSheet.atlas(macePicture, maceAtlas.frames), pieces: { right: maceAtlas.right, left: maceAtlas.left } })
    const missileSheet = IndexedSheet.atlas(missilePicture, Object.values(missiles.frames))
    // The places' maps and ground heights as loaded, which the creatures change as they play
    const maps = new Map([...places.values()].map((p) => [p.foreground.map, p.foreground.map.tiles.slice()]))
    const heights = new Map([...places.values()].map((p) => [p.ground.data, p.ground.data.heights.map((h) => h.slice())]))
    const newGame = (): PlayMode => {
      // The original's variables as a new game sets them ($1D48): cleared, file 53 loaded (the hero's energy, the
      // panel's slots, the place), the items' definitions copied into the game's object table; the chosen slot's
      // item in hand
      const [from, to] = ClientAssembly.CLEARED
      ram.load(from, new Uint8Array(to - from))
      ram.load(ClientAssembly.START, variables)
      for (let i = 0; i < ClientAssembly.ITEM_ENTRIES; i++) {
        const a = ClientAssembly.ITEMS + i * 0x12
        const e = ClientAssembly.ITEM_TABLE + i * 0x40
        ram.setL(e + 0x1a, ram.l(a))
        ram.setW(e + 0x22, ram.w(a + 4))
        for (let k = 0; k < 3; k++) ram.setL(e + 0x34 + k * 4, ram.l(a + 6 + k * 4))
      }
      ram.setB(SpriteObject.IN_HAND, ram.b(SpriteObject.SLOTS + ram.b(SpriteObject.CHOSEN)))
      // The place's name in the window ($257E)
      ram.setL(Talk.MESSAGE, ClientAssembly.FIRST_MESSAGE)
      ram.setB(Talk.REQUEST, 3)
      for (const [map, tiles] of maps) map.tiles = tiles.slice()
      for (const [ground, h] of heights) ground.heights = h.map((column) => column.slice())
      // The hero's colours into the copper lists ($1D7E)
      Copper.HERO_OWN.forEach((v, i) => Copper.set(ram, Copper.HERO_WORDS + i * 4, v))
      for (const p of places.values()) p.copper.shift = 0
      // Where a new game starts: the start place's camera
      const at = start.screen({ x: start.data.start![0], y: start.data.start![1] })
      const hero = new Hero({ sheet: heroSheet, deathSheet, ground: start.ground, mace, x: at.left + heroOnScreen.x, y: at.top + heroOnScreen.y })
      if (start.data.facing) hero.facing = start.data.facing
      const arms = new Arms({
        ram,
        sheet: missileSheet,
        frames: Object.keys(missiles.frames),
        world: { effect: (name) => sounds.effect(name), heal: (amount) => hero.heal(amount) }
      })
      const text = new TextStrip({ font, colours: layout.text.colours, rows: layout.text.rows, left: layout.text.left })
      const talk = new Talk({
        ram,
        world: {
          // The people's routines of the place the hero is in
          routine: (address, _person, next) => {
            const place = game.place
            const routine = TalkRoutines.of(place.name).get(address)
            if (!routine) return next
            return routine({
              ram,
              random: () => place.creatures?.random() ?? 0,
              useOffered: () => arms.usedUp(ram.b(Talk.OFFERED)),
              give: (entry) => place.object?.give(entry)
            }, next)
          },
          hurt: (damage) => { hero.hurt(damage) }
        }
      })
      const game = new PlayMode({ screen: frame, frame: window, display, places, place: start, hero, panel, text, talk, soundtrack, ram, arms, input: engine.input, heroOnScreen })
      play = game
      return game
    }
    const pictureMode = new PictureMode({ frame, display, input: engine.input })
    // The title's menu as the original starts it: the arrow on its last line, the game over sequence and music on
    ram.setB(TitleMode.ARROW, TitleMode.LINES[2])
    ram.setB(TitleMode.GAME_OVER, 0xff)
    ram.setB(TitleMode.MUSIC, 0xff)
    const titlePicture = fullPictures.get('title')!
    const title = (f: Flow): TitleMode => new TitleMode({
      frame,
      display,
      input: engine.input,
      ram,
      picture: titlePicture.surface,
      palette: titlePicture.data.palette,
      pieces: titlePieces,
      world: { start: () => f.start(), music: (on) => { soundtrack.on = on } }
    })
    const intro = (f: Flow): IntroMode => new IntroMode({
      frame,
      display,
      stage: introStage,
      second: introSecond,
      world: { secondPart: () => f.introSound(), done: () => f.title() }
    })
    const flow = new Flow({ engine, ram, title, intro, pictureMode, pictures: fullPictures, soundtrack, newGame })
    // The keys pressed while playing, for the talk (a key held down is pressed once)
    page.window.addEventListener('keydown', (e) => {
      if (play && engine.mode === play && !e.repeat) play.talk.key(e.code)
    })
    return { display, flow, sounds }
  }

  /** The full pictures: the title, those shown while a place loads, the game over, the ending. */
  async fullPictures (pictures: Pictures): Promise<Map<string, Picture>> {
    const data = await this.site.json('data/pictures.json') as PicturesData
    const names = Object.keys(data)
    const surfaces = await Promise.all(names.map((n) => pictures.surface('data/pictures/' + n + '.png')))
    return new Map(names.map((n, i) => [n, { surface: surfaces[i], data: data[n] }]))
  }

  /** Each place's object frames. */
  async objectPictures (pictures: Pictures, data: ObjectsData): Promise<Map<string, IndexedSurface>> {
    const names = Object.keys(data.places)
    const surfaces = await Promise.all(names.map((n) => pictures.surface('data/objects/' + n + '.png')))
    return new Map(names.map((n, i) => [n, surfaces[i]]))
  }

  /** Each place's creatures: their frames and groups. */
  async placeCreatures (data: CreaturesData): Promise<Map<string, PlaceCreatures>> {
    const names = Object.keys(data.places)
    const places = await Promise.all(names.map((n) => this.site.json('data/creatures/' + n + '.json') as Promise<PlaceCreatures>))
    return new Map(names.map((n, i) => [n, places[i]]))
  }

  /** Each place's creatures' memory. */
  async regions (data: CreaturesData): Promise<Map<string, Uint8Array>> {
    const names = Object.keys(data.places)
    const bytes = await Promise.all(names.map((n) => this.site.bytes('data/creatures/' + n + '.bin')))
    return new Map(names.map((n, i) => [n, bytes[i]]))
  }

  /** Each place's creature frames. */
  async creaturePictures (pictures: Pictures, data: CreaturesData): Promise<Map<string, IndexedSurface>> {
    const names = Object.keys(data.places)
    const surfaces = await Promise.all(names.map((n) => pictures.surface('data/creatures/' + n + '.png')))
    return new Map(names.map((n, i) => [n, surfaces[i]]))
  }

  /** Each folder of places' pictures and maps, loaded once. */
  async folders (pictures: Pictures, places: PlaceData[]): Promise<Map<string, PlaceFolder>> {
    const page = this.site
    const out = new Map<string, PlaceFolder>()
    const names = [...new Set(places.map((p) => p.folder))]
    await Promise.all(names.map(async (name) => {
      const dir = 'data/places/' + name + '/'
      const withLandscape = places.some((p) => p.folder === name && p.landscape !== null && p.mode >= 0)
      const [tiles, map, ground, screen, landscape] = await Promise.all([
        pictures.surface(dir + 'tiles.png'),
        page.json(dir + 'map.json') as Promise<MapData>,
        page.json(dir + 'ground.json') as Promise<GroundData>,
        page.json(dir + 'screen.json') as Promise<ScreenData>,
        withLandscape ? pictures.surface(dir + 'landscape.png') : Promise.resolve(null)
      ])
      out.set(name, { foreground: new Foreground({ tiles, map }), ground, screen, landscape })
    }))
    return out
  }
}

/** A folder of a place's pictures and maps, loaded. */
interface PlaceFolder {
  foreground: Foreground
  ground: GroundData
  screen: ScreenData
  landscape: IndexedSurface | null
}
