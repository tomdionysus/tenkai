// The setup screen on Tetracorp's picture: PRESENTING TETRACORP at the start (WELCOME TO TETRACORP later), the
// typewriter's adverts every so often, and the line of choices: LOAD and SAVE (the server's saved games), ALIEN (the
// alien choice), FX and SPEECH (the sounds on and off), DOS (leaving: not in a page), END (into the mission: a new one
// at the start, else back to the one under way).

import { FullScreen } from './FullScreen.ts'
import type { IndexedSurface } from '../../../index.ts'
import type { SetupCodeScreen } from '../common/types.ts'
import type { Gui } from './Gui.ts'

/** The options of a {@link SetupScreen}. */
export interface SetupScreenOptions {
  gui: Gui
  alien: () => void
  saves: (saving: boolean) => void
}

export class SetupScreen extends FullScreen {
  declare alien: () => void
  declare saves: (saving: boolean) => void
  declare code: SetupCodeScreen
  /** The line shown in place of the second (a sound switched), or null. */
  declare note: number | null
  declare advert: number | null

  /**
   * @param options
   * @param options.gui
   * @param options.alien Opens the alien choice
   * @param options.saves Opens the saved games (`saving`)
   */
  constructor ({ gui, alien, saves }: SetupScreenOptions) {
    super({ gui, picture: 'tetracorp', shown: () => !!gui.session.state && gui.session.state.phase === 'setup' })
    this.alien = alien
    this.saves = saves
    this.code = gui.layout.codeScreens.setup
    this.note = null
    this.advert = null
  }

  /** Shown at the start (phase setup) and when opened from the game's menu. */
  get starting (): boolean | null {
    return this.state && this.state.phase === 'setup'
  }

  content (s: IndexedSurface): void {
    if (!this.state) return
    const font = 'window'
    const colour = this.code.colour - 16
    const first = this.starting ? 563 : 562
    let total = this.type(s, this.text(first), 16, 16, { font, colour, window: true })
    if (this.note) {
      this.gui.text.draw(s, this.text(this.note), 16, 32, { font, colour, window: true })
    } else if (!this.starting && !this.state.scenario) total += this.type(s, this.text(69), 16, 32, { font, colour, window: true, from: total })
    if (this.frames % this.code.advert.everyFrames === 0) this.advert = this.code.advert.texts[Math.floor(this.gui.fraction() * this.code.advert.texts.length)]
    if (this.advert && this.frames > 120) this.gui.text.draw(s, this.text(this.advert), 16, 40, { font, colour, window: true })
    this.tick(total)
    if (this.frames > 60) this.gui.text.draw(s, this.text(593), 16, 182, { font, colour, window: true })
  }

  press (x: number, y: number): void {
    const choice = this.choice('setup', x, y)
    switch (choice) {
      case 'alien':
        this.alien()
        break
      case 'fx':
        this.note = this.gui.sounds && this.gui.sounds.toggle('effects') ? 566 : 567
        break
      case 'speech':
        this.note = this.gui.sounds && this.gui.sounds.toggle('speech') ? 564 : 565
        break
      case 'load':
        this.saves(false)
        break
      case 'save':
        if (!this.starting) this.saves(true)
        break
      case 'end':
        if (this.starting) this.gui.session.act({ type: 'start' })
        else this.close()
        break
    }
  }
}
