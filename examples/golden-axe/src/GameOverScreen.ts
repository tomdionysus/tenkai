// GAME OVER, then the title.

import type { Mode } from '../../../lib/GameEngine.ts'
import type Input from '../../../lib/Input.ts'
import type { Size } from '../../../lib/types.ts'
import type { Fonts } from './Fonts.ts'
import type { Sound } from './Sound.ts'
import type { Flow, ScreenParts } from './Flow.ts'

export class GameOverScreen implements Mode {
  declare view: Size
  declare fonts: Fonts
  declare input: Input
  declare sound: Sound
  declare flow: Flow
  declare timer: number

  /**
   * @param parts
   * @param parts.view The screen's size
   * @param parts.fonts
   * @param parts.input
   * @param parts.sound
   * @param parts.flow `title()`
   */
  constructor ({ view, fonts, input, sound, flow }: ScreenParts) {
    this.view = view
    this.fonts = fonts
    this.input = input
    this.sound = sound
    this.flow = flow
    this.timer = 0
  }

  enter (): void { this.sound.playTrack('game-over', false) }

  update (): void {
    if (++this.timer > 60 * 6 || (this.timer > 60 && this.input.pressed('start'))) this.flow.title()
  }

  draw (context: CanvasRenderingContext2D): void {
    context.fillStyle = '#000'
    context.fillRect(0, 0, this.view.width, this.view.height)
    this.fonts.draw(context, 'GAME OVER', this.view.width / 2, 100, 'bigOrange', 'center')
  }
}
