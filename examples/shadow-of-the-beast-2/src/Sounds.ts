import type SoundManager from '../../../lib/SoundManager.ts'
import type { SoundHandle } from '../../../lib/SoundManager.ts'
import type { SoundsData } from './types.ts'

/**
 * The game's music and sound effects, as the original plays them: one tune at a time, looped where it loops; each
 * effect on the Paula channel the original plays it on, heard from that channel's side (0 and 3 left, 1 and 2
 * right), a new effect on a channel cutting off the one before. Without a manager it is silent and loads nothing.
 */
export class Sounds {
  /** Where each Paula channel is heard from */
  static readonly PAN = [-1, 1, 1, -1]

  declare manager: SoundManager | null
  declare data: SoundsData
  declare tune: string | null
  declare music: SoundHandle | null
  /** The effect playing on each Paula channel */
  declare channels: Array<SoundHandle | null>
  /** Whether effects are heard (the title's "Music & Fx") */
  declare on: boolean

  constructor ({ manager, data }: { manager: SoundManager | null, data: SoundsData }) {
    this.manager = manager
    this.data = data
    this.tune = null
    this.music = null
    this.channels = [null, null, null, null]
    this.on = true
  }

  /** Play a tune (from its start, unless it is playing already), or none. */
  play (tune: string | null): void {
    if (tune === this.tune) return
    this.music?.stop()
    this.music = null
    this.tune = tune
    const t = tune === null ? undefined : this.data.music[tune]
    if (!t || !this.manager) return
    const rate = this.data.rate
    this.music = this.manager.play(t.file, t.loop
      ? { channel: 'music', loop: true, loopStart: t.loop.start / rate, loopEnd: t.loop.end / rate }
      : { channel: 'music' })
  }

  /** The tune's volume, 0 to 1. */
  musicVolume (v: number): void {
    if (this.music) this.music.volume = v
  }

  /** A tune's length in frames of 50 a second. */
  frames (tune: string): number {
    const t = this.data.music[tune]
    return t ? Math.ceil(t.samples / this.data.rate * 50) : 0
  }

  /** Play an effect on its channel. */
  effect (name: string): void {
    const e = this.data.effects[name]
    if (!e || !this.manager || !this.on) return
    const channel = e.channels[0] ?? 1
    this.channels[channel]?.stop()
    const rate = this.data.rate
    this.channels[channel] = this.manager.play(e.file, {
      pan: Sounds.PAN[channel],
      ...(e.loop ? { loop: true, loopStart: e.loop.start / rate, loopEnd: e.loop.end / rate } : {})
    })
  }

  /** Stop an effect that loops, wherever it plays. */
  stopEffect (name: string): void {
    const e = this.data.effects[name]
    if (!e) return
    for (const c of e.channels) this.channels[c]?.stop()
  }
}
