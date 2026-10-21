// The original's sound (notes/sound.md), played from the effects and tunes rendered from its own driver
// (tools/sounds.py) through Tenkai's SoundManager, on four of Tenkai's SoundVoices (the Paula channels) with the
// driver's rules:
//
// - a new effect replaces whatever is playing on its channel; a sample (ids $80-$87) on channel 3 cannot be cut
//   off on channel 3 until it ends;
// - while a tune plays it has all four channels and every effect is refused;
// - channel 2 carries the station's hum ($16), restarted whenever it holds nothing else. The hum also
//   cuts off the alien noise ($23) at once, so in the original the noise is almost never heard; the remake keeps
//   it that way (playing the noise instead was tried: a harsh roar, heard as a fault).

import { SoundVoices } from '../../../../index.js'

const HUM = 0x16
const NOISE = 0x23

export class GameSound {
  /**
   * @param {SoundManager} manager
   * @param {object} table The exported sounds.json: effects by id, tunes by number
   */
  constructor (manager, table) {
    this.manager = manager
    this.effects = table.effects
    this.tunes = table.tunes
    this.voices = new SoundVoices({ manager, count: 4 })
    this.tuneNumber = null
  }

  /** Each channel's last effect (a handle), or null. */
  get channels () {
    return this.voices.list
  }

  /** The tune's handle, or null. */
  get tune () {
    return this.voices.claimed
  }

  // The channel an effect plays on: the one asked for, or the first the original uses for it
  channelOf (id, channel) {
    if (channel !== undefined && channel !== null) return channel
    const c = this.effects[id] && this.effects[id].channel
    return c ? Number(c[0]) : 0
  }

  get tunePlaying () {
    return this.voices.claimPlaying
  }

  /**
   * Start effect `id` on a channel; `rate` plays a sample at another period (recorded period / new).
   * `id` is a number, or for an effect rendered retuned a string such as '9/0e' (effect 9 with the high byte of its reset period set to 14).
   */
  effect (id, channel, rate = 1) {
    const e = this.effects[id]
    if (!e) return null
    const c = this.channelOf(id, channel)
    const sample = id >= 0x80
    const looping = e.loopStart !== undefined
    // A sample on channel 3 is not cut off there until it ends
    const handle = this.voices.play(c, e.file, { loop: looping, loopStart: e.loopStart, loopEnd: e.loopEnd, rate }, { hold: sample && c === 3 })
    if (!handle) return null
    handle.sample = sample
    handle.id = id
    // Seconds since it was started: a render of the same effect retuned (tools/hum_retunes.py) takes
    // over from the same point of its loop
    const context = this.manager.context
    const start = context ? context.currentTime : 0
    handle.elapsed = () => context ? context.currentTime - start : 0
    return handle
  }

  /** Start a tune (the original's curtune): only if it is not the one already playing; it takes every channel. */
  playTune (n) {
    if (this.tuneNumber === n && this.tunePlaying) return
    const t = this.tunes[n]
    if (!t) return
    this.tuneNumber = n
    this.voices.claim(t.file, { channel: 'music', loop: !t.ends, loopStart: t.loopStart, loopEnd: t.loopEnd })
  }

  /** Everything silenced (the sound driver's stop: the tune stopped and every channel given the silence $2F). */
  silence () {
    this.voices.stop()
    this.tuneNumber = null
  }

  stopTune () {
    this.voices.release()
    this.tuneNumber = null
  }

  /**
   * Each frame of play: keep channel 2 going with the hum, or with the alien noise at `level` (0 to 48) when
   * there are aliens in the officer's zone.
   */
  updateAmbient (level) {
    if (this.tunePlaying) return
    const want = HUM
    const h = this.channels[2]
    if (h && h.playing) {
      if (h.id === want) {
        if (want === NOISE) h.volume = level / 48
        return
      }
      // Another effect on channel 2 (a lift, a console) plays out first
      if (h.id !== HUM && h.id !== NOISE) return
    }
    const fresh = this.effect(want, 2)
    if (fresh && want === NOISE) fresh.volume = level / 48
  }
}
