// The alert light on the panel: it pulses by the alert's level (green, yellow, orange, red; faster the higher), and
// each time its pulse starts again above green it beeps and pays points.

import { Thing } from './Thing.js'
import { Frames } from './Frames.js'

const LEVEL_SHIFT = 6 // the alert's level: the top two bits of its low eight

export class AlertLight extends Thing {
  /**
   * @param {object} options
   * @param {Player} options.player
   * @param {object} options.pulses each level's pulse: { list (its animation, by name), sound, points } (alert.json)
   * @param {object} options.animations the animation lists by name
   * @param {Sounds} options.sounds the player's sound
   * @param {function} options.away `()` whether the player is away at a screen (it hears nothing of the deck)
   */
  constructor ({ player, pulses, animations, sounds, away = () => false }) {
    super()
    this.away = away
    this.player = player
    this.sounds = sounds
    this.pulses = pulses
    this.animations = animations
    this.level = 0
  }

  * life () {
    this.restart()
    for (;;) {
      this.pulse.advance()
      yield
      if (this.pulse.result >= Frames.RESTARTED) this.restart()
    }
  }

  // Its pulse from the start, by the alert's level now; points paid above green
  restart () {
    this.level = ((this.player.alert & 0xff) >> LEVEL_SHIFT) & 3
    const p = this.pulses[this.level]
    this.pulse = new Frames({ animations: this.animations, list: p.list })
    if (p.sound && !this.away()) this.sounds.sound(p.sound, 2)
    if (p.points) this.player.scoreToAdd = this.player.scoreToAdd + p.points
  }
}
