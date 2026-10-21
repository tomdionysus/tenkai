// After the last round of the demo: the logo over the throne room, TO BE CONTINUED, the score.

export class EndingScreen {
  /**
   * @param {object} parts
   * @param {{width: number, height: number}} parts.view The screen's size
   * @param {Fonts} parts.fonts
   * @param {PictureAtlas} parts.art
   * @param {HTMLImageElement} parts.logo The logo picture
   * @param {Input} parts.input
   * @param {Sound} parts.sound
   * @param {Flow} parts.flow `title()`
   * @param {object} parts.carry What the player finished with (score)
   */
  constructor ({ view, fonts, art, logo, input, sound, flow, carry }) {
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

  enter () { this.sound.playTrack('thief') }

  update () {
    if (++this.timer > 60 * 10 || (this.timer > 90 && this.input.pressed('start'))) this.flow.title()
  }

  draw (context) {
    this.art.draw(context, 'throne', 0, 0)
    context.fillStyle = 'rgba(0, 0, 0, 0.6)'
    context.fillRect(0, 0, this.view.width, this.view.height)
    context.drawImage(this.logo, 22, 4)
    this.fonts.draw(context, 'TO BE CONTINUED', this.view.width / 2, 190, 'orange', 'center')
    this.fonts.draw(context, 'SCORE ' + String(this.carry.score).padStart(7, '0'), this.view.width / 2, 204, 'blue', 'center')
  }
}
