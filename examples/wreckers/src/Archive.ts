// The game clock and the message archive (the original's mode 12, key M; notes/ui.md): every message is logged
// with the clock as it starts on the status line, the last 7 kept, and the archive screen lists them.

import { FrameClock } from '../../../index.ts'
import type { BitmapFont } from '../../../index.ts'

/** The original's two fonts. */
export interface FontPair {
  large: BitmapFont
  small: BitmapFont
}

/** A logged message: the clock as it started, and its text. */
export interface ArchiveEntry {
  time: string
  text: string
}

export class Archive {
  declare fonts: FontPair
  declare entries: ArchiveEntry[]
  declare seconds: number
  declare clock: FrameClock

  /**
   * @param fonts { large, small }: the original's fonts (BitmapFont)
   */
  constructor (fonts: FontPair) {
    this.fonts = fonts
    this.entries = []
    // The clock: seconds since the start, whole, stopped while paused (Tenkai's FrameClock at one a second)
    this.seconds = 0
    this.clock = new FrameClock(1)
  }

  update (dt: number): void {
    this.seconds += this.clock.frames(dt)
  }

  /** The clock in the original's frames (50 a second), for an animation timed by it. */
  get frame (): number {
    return Math.floor((this.seconds + this.clock.time) * 50)
  }

  // H.MM.SS, as the original shows it (hours without the tens)
  time (seconds: number = this.seconds): string {
    const h = Math.floor(seconds / 3600) % 10
    const m = Math.floor(seconds / 60) % 60
    const s = seconds % 60
    return h + '.' + String(m).padStart(2, '0') + '.' + String(s).padStart(2, '0')
  }

  /** Log a message as it starts on the status line. */
  log (text: string): void {
    this.entries.push({ time: this.time(), text })
    if (this.entries.length > 7) this.entries.shift()
  }

  // The view cleared, the header (text 107 with the clock, colour 14, line 7), then each entry 16 lines apart
  // from line 23: the time at x 40 in the large font, the message at x 104 in the small font, 44 characters a
  // line
  draw (context: CanvasRenderingContext2D): void {
    context.fillStyle = '#000'
    context.fillRect(32, 7, 256, 128)
    this.fonts.large.draw(context, this.time() + '  MESSAGE ARCHIVE', 40, 7, { colour: '#eeee00' })
    this.entries.forEach((e, i) => {
      const y = 23 + 16 * i
      this.fonts.large.draw(context, e.time, 40, y, { colour: '#cc4422' })
      this.fonts.small.draw(context, e.text, 104, y + 1, { colour: '#eeeeee', maxWidth: 44 * 4 })
    })
  }
}
