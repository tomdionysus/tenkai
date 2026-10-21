// The player select with the arcade's countdown: Gilius Thunderhead, Ax Battler or Tyris Flare.

import type { Mode } from '../../../lib/GameEngine.ts'
import type Input from '../../../lib/Input.ts'
import type PictureAtlas from '../../../lib/PictureAtlas.ts'
import type { Size } from '../../../lib/types.ts'
import type { Fonts } from './Fonts.ts'
import type { Sound } from './Sound.ts'
import type { Flow, ScreenParts } from './Flow.ts'
import type { HeroName } from './types.ts'

const NAMES: HeroName[] = ['gilius', 'ax', 'tyris']
const TITLES = ['GILIUS THUNDERHEAD', 'AX BATTLER', 'TYRIS FLARE']

export class SelectScreen implements Mode {
  declare view: Size
  declare fonts: Fonts
  declare art: PictureAtlas
  declare input: Input
  declare sound: Sound
  declare flow: Flow
  declare timer: number
  /** The hero chosen, by index */
  declare choice: number

  /**
   * @param parts
   * @param parts.view The screen's size
   * @param parts.fonts
   * @param parts.art
   * @param parts.input
   * @param parts.sound
   * @param parts.flow `after(seconds, fn)`, `isCurrent(screen)`, `startGame(hero)`
   */
  constructor ({ view, fonts, art, input, sound, flow }: ScreenParts) {
    this.view = view
    this.fonts = fonts
    this.art = art
    this.input = input
    this.sound = sound
    this.flow = flow
    this.timer = 0
    this.choice = 1
  }

  enter (): void {
    this.flow.after(0.6, () => this.flow.isCurrent(this) && this.sound.playTrack('player-select'))
  }

  update (): void {
    const input = this.input
    this.timer++
    if (input.pressed('left')) this.choice = (this.choice + 2) % 3
    if (input.pressed('right')) this.choice = (this.choice + 1) % 3
    const timeUp = this.timer >= 60 * 10
    if (input.pressed('start') || input.pressed('attack') || timeUp) this.flow.startGame(NAMES[this.choice])
  }

  draw (context: CanvasRenderingContext2D): void {
    const f = this.fonts
    this.art.draw(context, 'throne', 0, 0)
    this.art.draw(context, 'skeleton', 5, 40)
    this.art.draw(context, 'selectTitle', 60, 6)
    NAMES.forEach((name, i) => {
      const x = 60 + i * 80
      this.art.draw(context, name, x, 92)
      if (i === this.choice && Math.floor(this.timer / 8) % 2 === 0) {
        context.strokeStyle = '#ffd030'
        context.strokeRect(x - 4.5, 88.5, 62, 90)
      }
    })
    f.draw(context, TITLES[this.choice], this.view.width / 2, 186, 'orange', 'center')
    f.draw(context, String(Math.max(0, 9 - Math.floor(this.timer / 60))), 300, 10, 'bigBlue', 'right')
  }
}
