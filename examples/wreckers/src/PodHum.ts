// The Battlepod's hum, as the client plays it: effect 9 on channel 2, which the pod's beam retunes. The beam writes
// the high byte of channel 2's reset period, so effect 9 comes back every 5 ticks of the driver to period 3,336 while
// firing, 3,592 not, instead of the station's 1,800: the same hum about an octave lower, a little higher while
// firing. The two are rendered from the driver (sounds.json, tools/hum_retunes.py); a change goes over to the other
// at the same point of the loop (the original goes over at the next reset, up to 4 ticks of 50 Hz later). If
// something else has taken channel 2 (the station hum after a screen, which is effect 9 too, so the original retunes
// it at once), the pod's hum is started again.

const HUM = '9/0e'
const HUM_FIRING = '9/0d'

import type { EffectHandle, EffectId } from './GameSound.ts'

/** What plays the hum: `effect(id, channel)`, returning the playing sound's handle. */
export interface HumPlayer {
  effect (id: EffectId, channel?: number): EffectHandle | null
}

export class PodHum {
  declare sound: HumPlayer
  declare hum: EffectHandle | null
  declare id: EffectId | null
  declare active: boolean

  /** @param sound `effect(id, channel)`, returning the playing sound's handle */
  constructor (sound: HumPlayer) {
    this.sound = sound
    this.hum = null
    this.id = null
    this.active = false
  }

  /** After each tick: whether the pod runs and its beam fires. Entering the pod starts the hum afresh. */
  update (active: boolean, fire: boolean): void {
    if (active && !this.active) this.hum = null
    this.active = active
    if (!active) return
    const id = fire ? HUM_FIRING : HUM
    const old = this.hum
    if (old && old.playing && this.id === id) return
    // Where the old one is in the hum (the handle's elapsed: seconds from its start, or from where it was sought;
    // past the end the loop wraps round), so a retuned render takes over from the same point of its loop
    const at = old && old.playing ? old.elapsed : null
    const fresh = this.sound.effect(id, 2)
    if (fresh && at !== null) fresh.seek(at)
    this.hum = fresh
    this.id = id
  }
}
