// Golden Axe on Tenkai. LOCAL ONLY - uses Sega's copyrighted assets; see LOCAL-ONLY.md.
// The engine's options and the frame; the parts are built by src/GameAssembly.ts and the screens run by src/Flow.ts.

import { GameEngine } from '../../../index.ts'
import type { GameEngineOptions } from '../../../lib/GameEngine.ts'
import type Page from '../../../lib/Page.ts'
import type { Callback } from '../../../lib/types.ts'
import atlasesJson from '../data/atlases.json' with { type: 'json' }
import stagesJson from '../data/stages.json' with { type: 'json' }
import enemiesJson from '../data/enemies.json' with { type: 'json' }
import heroesJson from '../data/heroes.json' with { type: 'json' }
import { GameAssembly } from './GameAssembly.ts'
import type { Sound } from './Sound.ts'
import type { Flow } from './Flow.ts'
import type { Atlases, Stages, Enemies, Heroes } from './types.ts'

// The game's own data files, as their interfaces say they are
const atlases = atlasesJson as unknown as Atlases
const stages = stagesJson as unknown as Stages
const enemies = enemiesJson as unknown as Enemies
const heroes = heroesJson as unknown as Heroes

/** The options of {@link GoldenAxe}: the engine's, and its own. */
export interface GoldenAxeOptions extends GameEngineOptions {
  /** The page's globals (a Tenkai Page) */
  page: Page
  /** `random()`: 0 to 1 (optional, default the page's fraction, which the frame scripts seed) */
  random?: () => number
}

export class GoldenAxe extends GameEngine {
  declare page: Page
  declare random: () => number
  declare sound: Sound
  declare flow: Flow

  /**
   * @param options The engine's, and:
   * @param options.page The page's globals (a Tenkai Page)
   * @param options.random `random()`: 0 to 1 (optional, default the page's fraction, which the frame
   *   scripts seed)
   */
  constructor (options: GoldenAxeOptions) {
    super(Object.assign({
      enableScroll: false,
      enableZoom: false,
      startScreen: { title: 'GOLDEN AXE', year: 1989, publisher: 'Sega', cover: 'assets/cover.png' },
      pixelated: true,
      // Game logic runs in fixed 60Hz steps, like the arcade board, whatever the display's frame rate
      stepRate: 60,
      keys: {
        left: ['ArrowLeft'],
        right: ['ArrowRight'],
        up: ['ArrowUp'],
        down: ['ArrowDown'],
        attack: ['KeyZ', 'KeyA'],
        jump: ['KeyX', 'KeyS'],
        magic: ['KeyC', 'KeyD'],
        start: ['Enter', 'Space'],
        test: ['KeyT'],
        mute: ['KeyM']
      }
    }, options))
    this.page = options.page
    this.random = options.random || (() => this.page.fraction())
    // The packed sprite sheet, fetched by the build's version so a rebuilt sheet is never shown through a cached one
    this.addAsset('sprites', 'data/sprites.png?v=' + atlases.version)
    this.addAsset('level1', 'assets/level-1.png')
    this.addAsset('level2', 'assets/level-2.png')
    this.addAsset('font', 'data/font.png')
    this.addAsset('title', 'assets/title.png')
    this.addAsset('logo', 'data/logo.png')
  }

  init (callback: Callback): void {
    const parts = new GameAssembly({ engine: this, page: this.page, random: this.random, atlases, data: { stages, enemies, heroes } }).build()
    this.sound = parts.sound
    this.flow = parts.flow
    parts.loaded.then(() => {
      // ?round=2 jumps straight to a round, for testing
      const round = parseInt(new URLSearchParams(this.page.search).get('round') ?? '', 10)
      if (round > 0 && round <= stages.stages.length) this.flow.play(round - 1, {})
      else this.flow.title()
      callback()
    })
  }

  // Each game step runs the current screen's update
  update (dt: number): void {
    if (this.input.pressed('mute')) this.sound.muted = !this.sound.muted
    super.update(dt)
  }
}
