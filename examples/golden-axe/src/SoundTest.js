// Every effect and track, to check which sound is which by ear (T on the title).

import { Sound } from './Sound.js'

export class SoundTest {
  /**
   * @param {object} parts
   * @param {{width: number, height: number}} parts.view The screen's size
   * @param {Fonts} parts.fonts
   * @param {Input} parts.input
   * @param {Sound} parts.sound
   * @param {string[]} parts.music The tracks' names
   * @param {Flow} parts.flow `title()`
   */
  constructor ({ view, fonts, input, sound, music, flow }) {
    this.view = view
    this.fonts = fonts
    this.input = input
    this.sound = sound
    this.flow = flow
    this.index = 0
    this.items = []
    const names = {}
    for (const [name, n] of Object.entries(Sound.EFFECTS)) names[n] = name
    for (let i = 1; i <= Sound.EFFECT_COUNT; i++) this.items.push({ label: 'SE ' + String(i).padStart(2, '0') + ' ' + (names[i] || ''), effect: i })
    for (const m of music) this.items.push({ label: 'BGM ' + m, music: m })
  }

  enter () { this.sound.stopMusic() }

  update () {
    const input = this.input
    if (input.pressed('up')) this.index = (this.index + this.items.length - 1) % this.items.length
    if (input.pressed('down')) this.index = (this.index + 1) % this.items.length
    if (input.pressed('attack') || input.pressed('start')) {
      const item = this.items[this.index]
      if (item.effect) this.sound.play(item.effect)
      else this.sound.playTrack(item.music, false)
    }
    if (input.pressed('jump') || input.pressed('test')) this.flow.title()
  }

  draw (context) {
    const f = this.fonts
    context.fillStyle = '#000'
    context.fillRect(0, 0, this.view.width, this.view.height)
    f.draw(context, 'SOUND TEST', this.view.width / 2, 6, 'orange', 'center')
    const first = Math.max(0, Math.min(this.items.length - 20, this.index - 10))
    for (let i = first; i < first + 20 && i < this.items.length; i++) {
      f.draw(context, (i === this.index ? '> ' : '  ') + this.items[i].label, 40, 22 + (i - first) * 9, i === this.index ? 'orange' : 'blue')
    }
    f.draw(context, 'Z PLAY  X BACK', this.view.width / 2, 210, 'blue', 'center')
  }
}
