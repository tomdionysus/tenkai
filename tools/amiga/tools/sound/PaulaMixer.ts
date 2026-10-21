import { PaulaChannel } from './PaulaChannel.ts'

// Paula's sound from a log of the writes a program made to its registers (DMACON and AUD0-3's LC, LEN, PER, VOL),
// mixed through a model of its DMA (docs/07-sound.md): a channel latches its pointer and length when its DMA is
// switched on and again each time it reaches the end of the block; period and volume take effect at once; periods
// under 124 are clamped; a sample plays at clock / period bytes a second; channels 0 and 3 left, 1 and 2 right.
// The samples are read from a dump of chip memory.

export const PAL_CLOCK = 3546895
const CPU_PAL = 7093790
const MIN_PERIOD = 124

export interface PaulaMixerOptions {
  /** chip memory (the samples) */
  chip: Uint8Array
  /** samples a second out (default 44100) */
  rate?: number
  /** the channels mixed (default all) */
  channels?: number[]
  /** every channel into one (default false: 0 and 3 left, 1 and 2 right) */
  mono?: boolean
}

/** A register write: [cycle, register, value], anything after ignored. */
export type PaulaEvent = readonly [number, number, number, ...number[]]

export class PaulaMixer {
  declare chip: Uint8Array
  declare rate: number
  declare channels: number[]
  declare mono: boolean

  /**
   * @param options
   * @param options.chip chip memory (the samples)
   * @param options.rate samples a second out (default 44100)
   * @param options.channels the channels mixed (default all)
   * @param options.mono every channel into one (default false: 0 and 3 left, 1 and 2 right)
   */
  constructor ({ chip, rate = 44100, channels = [0, 1, 2, 3], mono = false }: PaulaMixerOptions) {
    this.chip = chip
    this.rate = rate
    this.channels = channels
    this.mono = mono
  }

  /**
   * Mixes events [cycle, register, value] (sorted) from `start` to `end` cycles into 16-bit samples (stereo
   * interleaved, unless mono).
   * @returns the samples
   */
  mix (events: Iterable<PaulaEvent>, start: number, end: number): Int16Array {
    const ch = [0, 1, 2, 3].map(() => new PaulaChannel())
    const total = Math.max(0, Math.floor((end - start) * this.rate / CPU_PAL))
    const left = new Float64Array(total)
    const right = new Float64Array(total)
    const render = (i0: number, i1: number): void => {
      for (const k of this.channels) {
        const c = ch[k]
        if (!c.on || !c.data || c.vol === 0 || i1 <= i0) continue
        const per = c.per ? Math.max(c.per, MIN_PERIOD) : 65536
        const step = PAL_CLOCK / per / this.rate
        const vol = Math.min(c.vol, 64)
        const buf = this.mono || k === 0 || k === 3 ? left : right
        let pos = c.pos
        for (let i = i0; i < i1; i++) {
          if (c.data.length) buf[i] += c.data[pos | 0] * vol
          pos += step
          if (pos >= c.data.length) {
            pos -= c.data.length
            c.latch(this.chip)
            if (pos >= c.data.length) pos = 0
          }
        }
        c.pos = pos
      }
    }
    let i = 0
    for (const [t, r, v] of events) {
      if (t < start) { this.apply(ch, r, v); continue }
      if (t > end) break
      const j = Math.max(0, Math.min(total, Math.floor((t - start) * this.rate / CPU_PAL)))
      if (j > i) { render(i, j); i = j }
      this.apply(ch, r, v)
    }
    if (total > i) render(i, total)
    const clamp = (v: number): number => Math.max(-32768, Math.min(32767, v))
    if (this.mono) return Int16Array.from(left, clamp)
    const out = new Int16Array(total * 2)
    for (let k = 0; k < total; k++) {
      out[k * 2] = Math.max(-32768, Math.min(32767, left[k]))
      out[k * 2 + 1] = Math.max(-32768, Math.min(32767, right[k]))
    }
    return out
  }

  // A register written
  apply (ch: PaulaChannel[], r: number, v: number): void {
    if (r === 0x96) {
      for (let k = 0; k < 4; k++) {
        if (!(v & (1 << k))) continue
        const c = ch[k]
        if (v & 0x8000) {
          if (!c.on) { c.on = true; c.latch(this.chip) }
        } else c.on = false
      }
      return
    }
    if (r < 0xa0 || r >= 0xe0) return
    const c = ch[(r - 0xa0) >> 4]
    switch ((r - 0xa0) & 0xf) {
      case 0x0: c.lc = ((v << 16) | (c.lc & 0xffff)) >>> 0; break
      case 0x2: c.lc = ((c.lc & 0xffff0000) | v) >>> 0; break
      case 0x4: c.len = v; break
      case 0x6: c.per = v; break
      case 0x8: c.vol = v & 0x7f; break
      default:
    }
  }
}
