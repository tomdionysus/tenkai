// The title screen, alternating with a second page as the arcade's attract mode does: here the controls.

export class TitleScreen {
  /**
   * @param {object} parts
   * @param {{width: number, height: number}} parts.view The screen's size
   * @param {Fonts} parts.fonts
   * @param {PictureAtlas} parts.art
   * @param {HTMLImageElement} parts.title The title picture
   * @param {Input} parts.input
   * @param {Sound} parts.sound
   * @param {Flow} parts.flow `select()`, `soundTest()`
   */
  constructor ({ view, fonts, art, title, input, sound, flow }) {
    this.view = view
    this.fonts = fonts
    this.art = art
    this.title = title
    this.input = input
    this.sound = sound
    this.flow = flow
    this.timer = 0
  }

  enter () { this.sound.stopMusic() }

  update () {
    this.timer++
    if (this.input.pressed('start')) {
      this.sound.resume()
      this.sound.playTrack('coin', false)
      this.flow.select()
    } else if (this.input.pressed('test')) {
      this.flow.soundTest()
    }
  }

  draw (context) {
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
