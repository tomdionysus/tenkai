// The map between rounds: the route revealed bit by bit, as if being drawn, then on to the next round.

import type { Mode } from '../../../lib/GameEngine.ts'
import type Input from '../../../lib/Input.ts'
import type PictureAtlas from '../../../lib/PictureAtlas.ts'
import type { Size } from '../../../lib/types.ts'
import type { Fonts } from './Fonts.ts'
import type { Sound } from './Sound.ts'
import type { ScreenParts } from './Flow.ts'

export class MapScreen implements Mode {
  declare view: Size
  declare fonts: Fonts
  declare art: PictureAtlas
  declare input: Input
  declare sound: Sound
  declare next: () => void
  declare timer: number

  /**
   * @param parts
   * @param parts.view The screen's size
   * @param parts.fonts
   * @param parts.art
   * @param parts.input
   * @param parts.sound
   * @param parts.next `next()`: the next round
   */
  constructor ({ view, fonts, art, input, sound, next }: ScreenParts & { next: () => void }) {
    this.view = view
    this.fonts = fonts
    this.art = art
    this.input = input
    this.sound = sound
    this.next = next
    this.timer = 0
  }

  enter (): void { this.sound.playTrack('old-map') }

  update (): void {
    if (++this.timer > 60 * 7 || (this.timer > 60 && this.input.pressed('start'))) this.next()
  }

  draw (context: CanvasRenderingContext2D): void {
    context.fillStyle = '#000'
    context.fillRect(0, 0, this.view.width, this.view.height)
    const x = 89
    this.art.draw(context, 'map', x, 0)
    const reveal = Math.min(141, Math.floor(this.timer / 2))
    this.art.draw(context, 'mapRoute', x, 0, { width: reveal })
    this.fonts.draw(context, 'TURTLE VILLAGE', this.view.width / 2, 200, 'orange', 'center')
    this.fonts.draw(context, 'IS A SHORTCUT', this.view.width / 2, 210, 'orange', 'center')
  }
}
