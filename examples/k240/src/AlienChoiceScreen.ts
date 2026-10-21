// The alien choice on the hologram: the race's portrait at the left in its own colours, its home planet turning, its
// name, home, description and difficulty at the right; NEXT shows the next race, PLAY starts a mission against it,
// END goes back.

import { IndexedSheet, Palette } from '../../../index.ts'
import type { IndexedSurface } from '../../../index.ts'
import { FullScreen } from './FullScreen.ts'
import type { Gui } from './Gui.ts'

/** The options of an {@link AlienChoiceScreen}. */
export interface AlienChoiceScreenOptions {
  gui: Gui
  back: () => void
}

export class AlienChoiceScreen extends FullScreen {
  declare back: () => void
  declare race: number
  /** The races' turning planets, each a sheet of frames, made as first shown. */
  declare planets: Record<number, IndexedSheet>

  /**
   * @param options
   * @param options.gui
   * @param options.back Back to the setup screen
   */
  constructor ({ gui, back }: AlienChoiceScreenOptions) {
    super({ gui, picture: 'hologram' })
    this.back = back
    this.race = 1
    this.planets = {}
  }

  open (): void {
    this.race = this.state && this.state.scenario ? this.state.scenario : 1
    super.open()
    this.colour()
  }

  /** The hologram's colours with the race's portrait (3-7) and planet (1-2) colours set in. */
  colour (): void {
    // The hologram is always loaded
    const base = this.art!.palette
    const p = new Palette({ size: 32, colors: base.colors })
    const s = this.gui.assets.races[this.race].scenario
    for (const part of [s.portrait.colours, s.planet.colours]) {
      for (const [n, css] of Object.entries(part)) {
        const c = Palette.fromCSS([css])
        p.set(Number(n), c.colors[0], c.colors[1], c.colors[2])
      }
    }
    this.picture.palette = p
  }

  planetFrames (race: number): IndexedSheet {
    if (!this.planets[race]) {
      const r = this.gui.assets.races[race]
      this.planets[race] = IndexedSheet.grid(r.planet, r.scenario.planet.width, r.scenario.planet.height, r.scenario.planet.frames)
    }
    return this.planets[race]
  }

  content (s: IndexedSurface): void {
    const r = this.gui.assets.races[this.race]
    const sc = r.scenario
    s.blit(r.portrait, { dx: sc.portrait.x, dy: sc.portrait.y })
    const frames = this.planetFrames(this.race)
    frames.draw(s, Math.trunc(this.frames / 4) % frames.length, sc.planet.x, sc.planet.y)
    const t = this.gui.text
    const opts = { colour: 13, font: 'window', window: false, wrap: 144 }
    t.draw(s, sc.name, 176, 34, opts)
    t.draw(s, sc.home, 176, 64, opts)
    t.draw(s, sc.description, 176, 84, opts)
    t.draw(s, sc.difficulty, 176, 164, opts)
    t.draw(s, this.text(591), 16, 172, { colour: 13, font: 'window', window: false })
  }

  press (x: number, y: number): void {
    switch (this.choice('alienChoice', x, y)) {
      case 'next':
        this.race = this.race % 6 + 1
        this.colour()
        break
      case 'play':
        this.gui.session.act({ type: 'scenario', scenario: this.race })
        this.gui.session.act({ type: 'start' })
        this.close()
        break
      case 'end':
        this.close()
        this.back()
        break
    }
  }
}
