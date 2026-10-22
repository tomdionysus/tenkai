// Shadow of the Beast II on Tenkai: the engine's options; the parts are built by src/ClientAssembly.ts.

import { GameEngine } from '../../../index.ts'
import type { GameEngineOptions } from '../../../lib/GameEngine.ts'
import type Page from '../../../lib/Page.ts'
import { ClientAssembly } from './ClientAssembly.ts'

/** The options of {@link Beast}: the engine's, and its own. */
export interface BeastOptions extends GameEngineOptions {
  /** The page's globals (a Tenkai Page) */
  page: Page
}

export class Beast extends GameEngine {
  declare page: Page

  constructor (options: BeastOptions) {
    super(Object.assign({
      enableScroll: false,
      enableZoom: false,
      startScreen: { title: 'SHADOW OF THE BEAST II', year: 1990, publisher: 'Psygnosis', cover: 'assets/cover.png' },
      pixelated: true,
      // The Amiga's PAL frame rate: the game moves once a frame
      stepRate: 50,
      keys: {
        left: ['ArrowLeft'],
        right: ['ArrowRight'],
        up: ['ArrowUp'],
        down: ['ArrowDown'],
        fire: ['Space', 'KeyX'],
        // The original chooses the panel's slots with F1 to F4; the number keys too, as browsers keep F1
        slot1: ['F1', 'Digit1'],
        slot2: ['F2', 'Digit2'],
        slot3: ['F3', 'Digit3'],
        slot4: ['F4', 'Digit4']
      }
    }, options))
    this.page = options.page
  }

  async init (): Promise<void> {
    const parts = await new ClientAssembly({ engine: this, page: this.page }).build()
    // The intro, then the title; with ?title in the page's address the title at once, with ?play play (for the checks)
    const search = this.page.window.location.search
    if (/[?&]play\b/.test(search)) parts.flow.start()
    else if (/[?&]title\b/.test(search)) parts.flow.title()
    else parts.flow.intro()
  }
}
