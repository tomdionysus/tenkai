// The one composition root: given the engine and the page, it loads the data, builds every part and says who is
// given what. Nothing here decides anything.

import { Assembly, IndexedScene, IndexedSurface } from '../../../index.ts'
import type { AssemblyParts } from '../../../lib/Assembly.ts'
import type GameClient from '../../../lib/GameClient.ts'
import type Page from '../../../lib/Page.ts'
import type { Beast } from './Beast.ts'
import { Colours } from './Colours.ts'
import { Pictures } from './Pictures.ts'
import { Foreground } from './Foreground.ts'
import { Hero } from './Hero.ts'
import { PlayMode } from './PlayMode.ts'
import type { MapData } from './types.ts'

/** Every part, built and wired. */
export interface BeastParts extends AssemblyParts {
  display: IndexedScene
  play: PlayMode
}

export class ClientAssembly extends Assembly<GameClient, BeastParts> {
  // The first place's colours at the top of the screen: the foreground's (0 to 7) and the hero's (17 to 19)
  static readonly COLOURS = [0x000, 0x344, 0x233, 0x122, 0x011, 0x221, 0x432, 0x544,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0x840, 0x520, 0x300]

  declare engine: Beast
  /** The page the data is fetched from */
  declare site: Page

  constructor ({ engine, page }: { engine: Beast, page: Page }) {
    super({ page })
    this.engine = engine
    this.site = page
  }

  /** Every part, once the data is loaded. */
  async build (): Promise<BeastParts> {
    const engine = this.engine
    const page = this.site
    const pictures = new Pictures(page)
    const [tiles, map, heroSheet] = await Promise.all([
      pictures.surface('data/places/karamoon/tiles.png'),
      page.json('data/places/karamoon/map.json') as Promise<MapData>,
      pictures.surface('data/hero.png')
    ])
    // The screen: one picture of the Amiga's colour numbers, shown through the place's palette
    const frame = new IndexedSurface({ width: engine.width, height: engine.height })
    const display = engine.addScene('display', new IndexedScene({ surface: frame, palette: Colours.palette(ClientAssembly.COLOURS) }))
    const foreground = new Foreground({ tiles, map })
    // The hero stands where the original keeps him: in the middle, his feet 129 lines down the window
    const heroOnScreen = { x: 144, y: 129 }
    // Where the original has him at the start of play: the screen's left edge at map column 167 and its top at
    // row 8, so his feet at (167 * 32 + 144, 8 * 32 + 129)
    const hero = new Hero({ sheet: heroSheet, x: 5488, y: 385 })
    const play = new PlayMode({ frame, foreground, hero, input: engine.input, heroOnScreen })
    return { display, play }
  }
}
