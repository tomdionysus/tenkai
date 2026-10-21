// The title screen, alternating with a second page as the arcade's attract mode does: here the controls.

import type { Mode } from '../../../lib/GameEngine.ts'
import type Input from '../../../lib/Input.ts'
import type PictureAtlas from '../../../lib/PictureAtlas.ts'
import type { Size } from '../../../lib/types.ts'
import type { Fonts } from './Fonts.ts'
import type { Sound } from './Sound.ts'
import type { Flow, ScreenParts } from './Flow.ts'

export class TitleScreen implements Mode {
  declare view: Size
  declare fonts: Fonts
  declare art: PictureAtlas
  declare title: HTMLImageElement
  declare input: Input
  declare sound: Sound
  declare flow: Flow
  declare timer: number

  /**
   * @param parts
   * @param parts.view The screen's size
   * @param parts.fonts
   * @param parts.art
   * @param parts.title The title picture
   * @param parts.input
   * @param parts.sound
   * @param parts.flow `select()`, `soundTest()`
   */
  constructor ({ view, fonts, art, title, input, sound, flow }: ScreenParts & { title: HTMLImageElement }) {
    this.view = view
    this.fonts = fonts
    this.art = art
    this.title = title
    this.input = input
    this.sound = sound
    this.flow = flow
    this.timer = 0
  }

  enter (): void { this.sound.stopMusic() }

  update (): void {
    this.timer++
    if (this.input.pressed('start')) {
      this.sound.playTrack('coin', false)
      this.flow.select()
    } else if (this.input.pressed('test')) {
      this.flow.soundTest()
    }
  }

  draw (context: CanvasRenderingContext2D): void {
    const f = this.fonts
    const blink = Math.floor(this.timer / 30) % 2 === 0
    if (Math.floor(this.timer / 420) % 2 === 0) {
      context.drawImage(this.title, 0, 0)
      if (blink) f.draw(context, 'PUSH START', this.view.width / 2, 186, 'blue', 'center')
      return
    }
    this.art.draw(context, 'throne', 0, 0)
    context.fillStyle = 'rgba(0, 0, 0, 0.6)'
    context.fillRect(0, 0, this.view.width, this.view.height)
    f.draw(context, 'HOW TO PLAY', this.view.width / 2, 24, 'bigOrange', 'center')
    const rows = [['ARROWS', 'MOVE'], ['TAP TAP', 'RUN'], ['Z', 'ATTACK'], ['X', 'JUMP'], ['X+Z', 'BACK ATTACK'], ['C', 'MAGIC'], ['M', 'MUTE'], ['T', 'SOUND TEST']]
    rows.forEach(([key, action], i) => {
      f.draw(context, key, 150, 60 + i * 12, 'orange', 'right')
      f.draw(context, action, 166, 60 + i * 12, 'blue')
    })
    if (blink) f.draw(context, 'PUSH START', this.view.width / 2, 172, 'blue', 'center')
    f.draw(context, 'TENKAI LOCAL DEMO - NOT FOR RELEASE', this.view.width / 2, 200, 'orange', 'center')
  }
}
