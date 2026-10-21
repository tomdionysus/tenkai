// The game's sound as the original's driver plays it, from the server's cues: effects by number on the four channels
// (a new one cuts what a channel plays unless that has the higher priority), the deck's hum on channel 3 unless it
// already plays it, the tune the server says is playing (looping where the original repeats it: the number's top bit,
// or a tune that goes on to itself), and the master volume faded a step each 50th of a second toward its target (at 0 every
// sound stops). The sounds were rendered from the original's driver (tools/export/sounds.ts); Tenkai plays them: the
// effects out of one file (effects.flac, each at its start for its length), each tune its own.

import { SoundManager, SoundVoices } from '../../../index.ts'
import type { SoundHandle, VoiceHandle } from '../../../index.ts'
import type { SoundCue, SoundsData } from '../common/types.ts'

/** A voice playing an effect, marked with the effect's number. */
type EffectHandle = VoiceHandle & { number?: number }

const CHANNELS = 4
const EFFECTS = 'effects.flac' // every effect, one after another
const HUM_CHANNEL = 3
const FULL = 0xff
const STEPS_A_SECOND = 50
// A tune's number: the tune, and its top bit to loop it
const TUNE = 0x7f
const LOOPED = 0x80

export class SoundPlayer {
  declare sounds: SoundsData
  declare manager: SoundManager
  declare voices: SoundVoices
  declare tune: SoundHandle | null
  declare playing: number
  declare level: number
  declare target: number
  declare step: number
  declare time: number

  /**
   * @param options
   * @param options.context the page's unlocked audio context
   * @param options.sounds sounds.json: { effects: { n: { start, seconds, priority } }, tunes: { n: { seconds, loop, next } } }
   */
  constructor ({ context, sounds }: { context: AudioContext, sounds: SoundsData }) {
    this.sounds = sounds
    this.manager = new SoundManager({ context, base: 'data/sounds/' })
    this.voices = new SoundVoices({ manager: this.manager, count: CHANNELS })
    this.tune = null
    this.playing = 0
    this.level = FULL
    this.target = FULL
    this.step = 0
    this.time = 0
  }

  /** A cue from the server. */
  cue ({ name, data }: SoundCue): void {
    switch (name) {
      case 'sound': this.effect(data.number, data.channel); break
      case 'hum': this.hum(data.number); break
      case 'volume': this.fade(data.target, data.step); break
      case 'silence': this.silence(); this.level = this.target = FULL; this.manager.volume = 1; break
      default:
    }
  }

  effect (number: number, channel: number): void {
    const fx = this.sounds.effects[number]
    if (!fx) return
    const handle: EffectHandle | null = this.voices.play(channel & (CHANNELS - 1), EFFECTS, { offset: fx.start, duration: fx.seconds }, { priority: fx.priority })
    if (handle) handle.number = number
  }

  hum (number: number): void {
    const now: EffectHandle | null = this.voices.playing(HUM_CHANNEL)
    if (now && now.number === number) return
    this.effect(number, HUM_CHANNEL)
  }

  /** The tune the game has playing (from its state): started when it changes, none for 0. */
  tuneIs (number: number): void {
    if (number === this.playing) return
    this.playing = number
    // A tune fading out with the volume ends when the fade does
    if (!number && this.target === 0) return
    if (this.tune) this.tune.stop()
    this.tune = null
    if (number) this.music(number)
  }

  music (number: number): void {
    const n = number & TUNE
    const tune = this.sounds.tunes[n]
    if (!tune) return
    if (this.tune) this.tune.stop()
    const loop = (number & LOOPED) !== 0 || tune.next === n
    this.tune = this.manager.play('tune-' + n + '.flac', { channel: 'music', loop, loopEnd: loop ? tune.loop : undefined })
  }

  fade (target: number, step: number): void {
    this.target = target
    this.step = step
  }

  /** Time passing: the master volume's fade. */
  update (seconds: number): void {
    if (this.level === this.target || !this.step) return
    this.time += seconds
    while (this.time >= 1 / STEPS_A_SECOND && this.level !== this.target) {
      this.time -= 1 / STEPS_A_SECOND
      const d = this.target - this.level
      this.level += Math.sign(d) * Math.min(Math.abs(d), this.step)
    }
    this.manager.volume = this.level / FULL
    if (this.level === 0) this.silence()
  }

  // The driver stops every sound when its volume reaches 0
  silence (): void {
    this.voices.stop()
    if (this.tune) this.tune.stop()
    this.tune = null
  }
}
