import type SoundManager from './SoundManager.ts'
import type { SoundHandle, SoundLayerOptions, SoundPlayOptions } from './SoundManager.ts'

/**
 * A fixed number of voices for a game's sounds, as old sound chips and drivers had (the Amiga's four channels): each
 * sound plays on a voice, and a new one replaces whatever that voice was playing, unless the sound playing is held
 * (it cannot be cut off until it ends) or has a higher priority. A claim (a tune) takes every voice: it stops them
 * all, and every other sound is refused while it plays. Sounds are played through a {@link SoundManager}.
 *
 * @example
const voices = new SoundVoices({ manager: game.sound, count: 4 })
voices.play(0, 'sfx/shot.wav')
voices.play(3, 'sfx/scream.wav', {}, { hold: true })   // not cut off on voice 3 until it ends
voices.claim('music/title.ogg', { channel: 'music', loop: true })
 */
class SoundVoices {
  declare manager: SoundManager
  /** Each voice's last sound (a SoundManager handle), or null. */
  declare list: Array<VoiceHandle | null>
  /** The sound holding every voice, or null. */
  declare claimed: SoundHandle | null

  /**
   * @param options
   * @param options.manager What plays the sounds
   * @param options.count How many voices (default 4)
   */
  constructor ({ manager, count = 4 }: SoundVoicesOptions) {
    this.manager = manager
    /** Each voice's last sound (a SoundManager handle), or null. */
    this.list = new Array(count).fill(null)
    /** The sound holding every voice, or null. */
    this.claimed = null
  }

  /** Whether a claim is playing (every other sound is refused). */
  get claimPlaying (): boolean {
    return !!(this.claimed && this.claimed.playing)
  }

  /** Voice v's sound while it plays, or null. */
  playing (v: number): VoiceHandle | null {
    const h = this.list[v]
    return h && h.playing ? h : null
  }

  /**
   * Play a sound on voice v, replacing what it plays, unless a claim is playing, or the voice's sound is held or of
   * a higher priority.
   * @param v The voice
   * @param src The sound, as for {@link SoundManager#play}
   * @param options For {@link SoundManager#play} (loop, rate, channel...)
   * @param rules
   * @param rules.hold Not to be cut off by another sound on this voice until it ends (default false)
   * @param rules.priority Cut off only by a sound of this priority or higher (default 0)
   * @returns The sound's handle, or null if refused
   */
  play (v: number, src: VoiceSource, options: SoundPlayOptions = {}, { hold = false, priority = 0 }: VoiceRules = {}): VoiceHandle | null {
    if (this.claimPlaying) return null
    const current = this.playing(v)
    if (current && (current.held || current.priority > priority)) return null
    if (this.list[v]) this.list[v].stop()
    // Made a VoiceHandle by the two lines after
    const handle = this.manager.play(src, options) as VoiceHandle
    handle.held = hold
    handle.priority = priority
    this.list[v] = handle
    return handle
  }

  /**
   * Play a sound that takes every voice: the voices and any claim before it are stopped.
   * @returns The sound's handle
   */
  claim (src: VoiceSource, options: SoundPlayOptions = {}): SoundHandle {
    this.release()
    this.stopVoices()
    this.claimed = this.manager.play(src, options)
    return this.claimed
  }

  /** Stop the claim, if any. */
  release (): void {
    if (this.claimed) this.claimed.stop()
    this.claimed = null
  }

  /** Stop every voice's sound. */
  stopVoices (): void {
    for (let v = 0; v < this.list.length; v++) {
      const h = this.list[v]
      if (h) h.stop()
      this.list[v] = null
    }
  }

  /** Silence: the claim and every voice stopped. */
  stop (): void {
    this.release()
    this.stopVoices()
  }
}

/** A sound as {@link SoundManager#play} takes it: a URL, or layers. */
export type VoiceSource = string | Array<string | SoundLayerOptions>

/** A sound playing on a voice: a {@link SoundHandle} with the rules it was played by. */
export type VoiceHandle = SoundHandle & {
  held: boolean
  priority: number
}

/** The options of a {@link SoundVoices}. */
export interface SoundVoicesOptions {
  manager: SoundManager
  count?: number
}

/** How a sound holds its voice, for [play()]{@link SoundVoices#play}. */
export interface VoiceRules {
  hold?: boolean
  priority?: number
}

export default SoundVoices
