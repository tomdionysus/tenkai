// The player select with the arcade's countdown: Gilius Thunderhead, Ax Battler or Tyris Flare.

const NAMES = ['gilius', 'ax', 'tyris']
const TITLES = ['GILIUS THUNDERHEAD', 'AX BATTLER', 'TYRIS FLARE']

export class SelectScreen {
  /**
   * @param {object} parts
   * @param {{width: number, height: number}} parts.view The screen's size
   * @param {Fonts} parts.fonts
   * @param {PictureAtlas} parts.art
   * @param {Input} parts.input
   * @param {Sound} parts.sound
   * @param {Flow} parts.flow `after(seconds, fn)`, `isCurrent(screen)`, `startGame(hero)`
   */
  constructor ({ view, fonts, art, input, sound, flow }) {
    this.view = view
    this.fonts = fonts
    this.art = art
    this.input = input
    this.sound = sound
    this.flow = flow
    this.timer = 0
    this.choice = 1
  }

  enter () {
    this.flow.after(0.6, () => this.flow.isCurrent(this) && this.sound.playTrack('player-select'))
  }

  update () {
    const input = this.input
    this.timer++
    if (input.pressed('left')) this.choice = (this.choice + 2) % 3
    if (input.pressed('right')) this.choice = (this.choice + 1) % 3
    const timeUp = this.timer >= 60 * 10
    if (input.pressed('start') || input.pressed('attack') || timeUp) this.flow.startGame(NAMES[this.choice])
  }

  draw (context) {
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
