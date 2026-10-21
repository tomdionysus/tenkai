// The map between rounds: the route revealed bit by bit, as if being drawn, then on to the next round.

export class MapScreen {
  /**
   * @param {object} parts
   * @param {{width: number, height: number}} parts.view The screen's size
   * @param {Fonts} parts.fonts
   * @param {PictureAtlas} parts.art
   * @param {Input} parts.input
   * @param {Sound} parts.sound
   * @param {function} parts.next `next()`: the next round
   */
  constructor ({ view, fonts, art, input, sound, next }) {
    this.view = view
    this.fonts = fonts
    this.art = art
    this.input = input
    this.sound = sound
    this.next = next
    this.timer = 0
  }

  enter () { this.sound.playTrack('old-map') }

  update () {
    if (++this.timer > 60 * 7 || (this.timer > 60 && this.input.pressed('start'))) this.next()
  }

  draw (context) {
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
