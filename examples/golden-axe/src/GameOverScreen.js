// GAME OVER, then the title.

export class GameOverScreen {
  /**
   * @param {object} parts
   * @param {{width: number, height: number}} parts.view The screen's size
   * @param {Fonts} parts.fonts
   * @param {Input} parts.input
   * @param {Sound} parts.sound
   * @param {Flow} parts.flow `title()`
   */
  constructor ({ view, fonts, input, sound, flow }) {
    this.view = view
    this.fonts = fonts
    this.input = input
    this.sound = sound
    this.flow = flow
    this.timer = 0
  }

  enter () { this.sound.playTrack('game-over', false) }

  update () {
    if (++this.timer > 60 * 6 || (this.timer > 60 && this.input.pressed('start'))) this.flow.title()
  }

  draw (context) {
    context.fillStyle = '#000'
    context.fillRect(0, 0, this.view.width, this.view.height)
    this.fonts.draw(context, 'GAME OVER', this.view.width / 2, 100, 'bigOrange', 'center')
  }
}
