// After the last round of the demo: the logo over the throne room, TO BE CONTINUED, the score.

import type { Mode } from '../../../lib/GameEngine.ts'
import type Input from '../../../lib/Input.ts'
import type PictureAtlas from '../../../lib/PictureAtlas.ts'
import type { Size } from '../../../lib/types.ts'
import type { Fonts } from './Fonts.ts'
import type { Sound } from './Sound.ts'
import type { Flow, ScreenParts } from './Flow.ts'
import type { Carry } from './types.ts'

export class EndingScreen implements Mode {
  declare view: Size
  declare fonts: Fonts
  declare art: PictureAtlas
  declare logo: HTMLImageElement
  declare input: Input
  declare sound: Sound
  declare flow: Flow
  declare carry: Carry
  declare timer: number

  /**
   * @param parts
   * @param parts.view The screen's size
   * @param parts.fonts
   * @param parts.art
   * @param parts.logo The logo picture
   * @param parts.input
   * @param parts.sound
   * @param parts.flow `title()`
   * @param parts.carry What the player finished with (score)
   */
  constructor ({ view, fonts, art, logo, input, sound, flow, carry }: ScreenParts & { logo: HTMLImageElement, carry: Carry }) {
    this.view = view
    this.fonts = fonts
    this.art = art
    this.logo = logo
    this.input = input
    this.sound = sound
    this.flow = flow
    this.carry = carry
    this.timer = 0
  }

  enter (): void { this.sound.playTrack('thief') }

  update (): void {
    if (++this.timer > 60 * 10 || (this.timer > 90 && this.input.pressed('start'))) this.flow.title()
  }

  draw (context: CanvasRenderingContext2D): void {
    this.art.draw(context, 'throne', 0, 0)
    context.fillStyle = 'rgba(0, 0, 0, 0.6)'
    context.fillRect(0, 0, this.view.width, this.view.height)
    context.drawImage(this.logo, 22, 4)
    this.fonts.draw(context, 'TO BE CONTINUED', this.view.width / 2, 190, 'orange', 'center')
    this.fonts.draw(context, 'SCORE ' + String(this.carry.score).padStart(7, '0'), this.view.width / 2, 204, 'blue', 'center')
  }
}
