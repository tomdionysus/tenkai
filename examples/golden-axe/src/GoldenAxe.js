// Golden Axe on Tenkai. LOCAL ONLY - uses Sega's copyrighted assets; see LOCAL-ONLY.md.
// The engine's options and the frame; the parts are built by src/GameAssembly.js and the screens run by src/Flow.js.

import { GameEngine } from '../../../index.js'
import atlases from '../data/atlases.json' with { type: 'json' }
import stages from '../data/stages.json' with { type: 'json' }
import enemies from '../data/enemies.json' with { type: 'json' }
import heroes from '../data/heroes.json' with { type: 'json' }
import { GameAssembly } from './GameAssembly.js'

export class GoldenAxe extends GameEngine {
  /**
   * @param {object} options The engine's, and:
   * @param {Page} options.page The page's globals (a Tenkai Page)
   * @param {function} options.random `random()`: 0 to 1 (optional, default the page's fraction, which the frame
   *   scripts seed)
   */
  constructor (options = {}) {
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
    // Every atlas of data/atlases.json has its picture beside it, fetched by the build's version so a rebuilt
    // sheet is never shown through a cached one
    for (const a of Object.keys(atlases)) if (typeof atlases[a] === 'object') this.addAsset(a, 'data/' + a + '.png?v=' + atlases.version)
    this.addAsset('level1', 'assets/level-1.png')
    this.addAsset('level2', 'assets/level-2.png')
    this.addAsset('font', 'data/font.png')
    this.addAsset('title', 'assets/title.png')
    this.addAsset('logo', 'data/logo.png')
  }

  init (callback) {
    const parts = new GameAssembly({ engine: this, page: this.page, random: this.random, atlases, data: { stages, enemies, heroes } }).build()
    this.sound = parts.sound
    this.flow = parts.flow
    parts.loaded.then(() => {
      // ?round=2 jumps straight to a round, for testing
      const round = parseInt(new URLSearchParams(this.page.search).get('round'), 10)
      if (round > 0 && round <= stages.stages.length) this.flow.play(round - 1, {})
      else this.flow.title()
      callback()
    })
  }

  // Each game step runs the current screen's update
  update (dt) {
    if (this.input.pressed('mute')) this.sound.muted = !this.sound.muted
    super.update(dt)
  }
}
