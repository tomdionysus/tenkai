// A player's sound, as the game asks for it, for its clients (src/SoundPlayer.ts): effects by number on a
// channel (one of four; the screen's left or right side for what is on the deck), the deck's hum, the master volume's
// fades and silences, and the tune playing. They go out as the player's events.

import type { MusicState, SoundCue } from '../../common/types.ts'

const CHANNELS = 4
const SCREEN_MIDDLE = 0xa0 // a thing right of it sounds on the right channel
const FULL = 0xff

export class Sounds {
  declare playing: number
  declare events: SoundCue[]

  /** @param state where the music stands (the start state's `music`): { playing } */
  constructor ({ playing = 0 }: Partial<MusicState> = {}) {
    /** The tune playing (0: none; its top bit: looped). */
    this.playing = playing
    this.events = []
  }

  /** An effect on a channel (none for effect 0, or a channel past the four). */
  sound (number: number, channel: number): void {
    if ((channel & 0xffff) >= CHANNELS || !(number & 0xff)) return
    this.events.push({ name: 'sound', data: { number: number & 0xff, channel: channel & 0xffff } })
  }

  /** An effect on the side of the screen a thing is on (its place across). */
  bySide (x: number, number: number): void {
    this.sound(number, ((x << 16) >> 16) >= SCREEN_MIDDLE ? 1 : 0)
  }

  /**
   * Up to four effects, one to each channel in turn, two to a 32-bit number in the low 8 bits of its halves (the
   * second pair as a 16-bit number, as the original's gives it, so the fourth is always none).
   */
  sounds (numbers: number, more = 0): void {
    const all = [numbers & 0xff, (numbers >>> 16) & 0xff, more & 0xff, (more >>> 16) & 0xff]
    all.forEach((n, channel) => this.sound(n, channel))
  }

  /** The deck's hum: an effect on channel 3, unless the channel plays it already. */
  hum (number: number): void {
    this.events.push({ name: 'hum', data: { number: number & 0xff } })
  }

  /** The master volume faded to a target (0 silent: every sound stops, the tune with them), so much a step. */
  volume (target: number, step: number): void {
    if ((target & 0xffff) === 0) this.playing = 0
    this.events.push({ name: 'volume', data: { target: target & 0xffff, step: step & 0xffff } })
  }

  /** Every sound stopped at once and the volume back to full. */
  silence (): void {
    this.playing = 0
    this.events.push({ name: 'silence', data: {} })
  }

  /** A tune asked for (none when it plays already). */
  music (number: number): void {
    if (this.playing === (number & 0xff)) return
    this.playing = number & 0xff
  }

  /** The events raised since last asked. */
  take (): SoundCue[] {
    const out = this.events
    this.events = []
    return out
  }

  static get FULL (): number { return FULL }
}
