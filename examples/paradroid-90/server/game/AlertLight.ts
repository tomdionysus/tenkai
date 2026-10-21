// The alert light on the panel: it pulses by the alert's level (green, yellow, orange, red; faster the higher), and
// each time its pulse starts again above green it beeps and pays points.

import { Thing } from './Thing.ts'
import { Frames } from './Frames.ts'
import type { Player } from '../../common/Player.ts'
import type { Named } from '../../common/Named.ts'
import type { Animation } from '../../common/Animation.ts'
import type { AlertPulse } from '../../common/types.ts'
import type { Sounds } from './Sounds.ts'
import type { Turns } from './types.ts'

/** The options of an {@link AlertLight}. */
export interface AlertLightOptions {
  player: Player
  pulses: AlertPulse[]
  animations: Named<Animation>
  sounds: Sounds
  away?: () => boolean
}

const LEVEL_SHIFT = 6 // the alert's level: the top two bits of its low eight

export class AlertLight extends Thing {
  declare away: () => boolean
  declare player: Player
  declare sounds: Sounds
  declare pulses: AlertPulse[]
  declare animations: Named<Animation>
  declare level: number
  declare pulse: Frames

  /**
   * @param options
   * @param options.player
   * @param options.pulses each level's pulse: { list (its animation, by name), sound, points } (alert.json)
   * @param options.animations the animation lists by name
   * @param options.sounds the player's sound
   * @param options.away `()` whether the player is away at a screen (it hears nothing of the deck)
   */
  constructor ({ player, pulses, animations, sounds, away = () => false }: AlertLightOptions) {
    super()
    this.away = away
    this.player = player
    this.sounds = sounds
    this.pulses = pulses
    this.animations = animations
    this.level = 0
  }

  * life (): Turns {
    this.restart()
    for (;;) {
      this.pulse.advance()
      yield
      if (this.pulse.result >= Frames.RESTARTED) this.restart()
    }
  }

  // Its pulse from the start, by the alert's level now; points paid above green
  restart (): void {
    this.level = ((this.player.alert & 0xff) >> LEVEL_SHIFT) & 3
    const p = this.pulses[this.level]
    this.pulse = new Frames({ animations: this.animations, list: p.list })
    if (p.sound && !this.away()) this.sounds.sound(p.sound, 2)
    if (p.points) this.player.scoreToAdd = this.player.scoreToAdd + p.points
  }
}
