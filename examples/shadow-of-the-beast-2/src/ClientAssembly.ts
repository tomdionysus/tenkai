// The one composition root: given the engine and the page, it loads the data, builds every part and says who is
// given what. Nothing here decides anything.

import { Assembly, IndexedFont, IndexedScene, IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { AssemblyParts } from '../../../lib/Assembly.ts'
import type GameClient from '../../../lib/GameClient.ts'
import type Page from '../../../lib/Page.ts'
import type { Beast } from './Beast.ts'
import { Colours } from './Colours.ts'
import { Copper } from './Copper.ts'
import { Pictures } from './Pictures.ts'
import { Foreground } from './Foreground.ts'
import { Ground } from './Ground.ts'
import { Hero } from './Hero.ts'
import { Landscape } from './Landscape.ts'
import { Mace } from './Mace.ts'
import { Panel } from './Panel.ts'
import { TextStrip } from './TextStrip.ts'
import { PlayMode } from './PlayMode.ts'
import type { AtlasData, FontData, GroundData, MapData, PanelData, ScreenData } from './types.ts'

/** Every part, built and wired. */
export interface BeastParts extends AssemblyParts {
  display: IndexedScene
  play: PlayMode
}

export class ClientAssembly extends Assembly<GameClient, BeastParts> {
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
    const place = 'data/places/karamoon/'
    const [tiles, map, groundData, screen, landscapePicture, heroSheet, deathSheet, layout, fontData, flask, icons, arrow, macePicture, maceAtlas] = await Promise.all([
      pictures.surface(place + 'tiles.png'),
      page.json(place + 'map.json') as Promise<MapData>,
      page.json(place + 'ground.json') as Promise<GroundData>,
      page.json(place + 'screen.json') as Promise<ScreenData>,
      pictures.surface(place + 'landscape.png'),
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
    // The screen: one picture of the Amiga's colour numbers, shown through the place's palettes by row
    const frame = new IndexedSurface({ width: engine.width, height: engine.height })
    const display = engine.addScene('display', new IndexedScene({ surface: frame, palette: Colours.palette(screen.rows[0][1]) }))
    const font = ClientAssembly.font(fontData)
    const copper = new Copper({ screen, textRows: layout.text.rows, textHeight: fontData.height })
    const text = new TextStrip({ font, colours: layout.text.colours, rows: layout.text.rows, left: layout.text.left })
    const panel = new Panel({ layout, flask, icons: IndexedSheet.grid(icons, Panel.ICON_W, Panel.ICON_H), arrow })
    const landscape = new Landscape({ picture: landscapePicture, speed: screen.landscape.speed, phase: screen.landscape.phase })
    const foreground = new Foreground({ tiles, map })
    const ground = new Ground({ foreground, data: groundData })
    // The hero stands where the original keeps him: the ground felt 144 pixels from the window's left, his feet on
    // its line 128
    const heroOnScreen = { x: 144, y: 128 }
    // Where the original has him at the start of play: in map column 171 and row 12, 26 pixels across and 30 down
    const mace = new Mace({ sheet: IndexedSheet.atlas(macePicture, maceAtlas.frames), pieces: { right: maceAtlas.right, left: maceAtlas.left } })
    const hero = new Hero({ sheet: heroSheet, deathSheet, ground, mace, x: 171 * 32 + 26, y: 12 * 32 + 30 })
    const play = new PlayMode({ frame, display, copper, landscape, foreground, hero, panel, text, input: engine.input, heroOnScreen, heroBehind: screen.heroBehind })
    return { display, play }
  }
}
