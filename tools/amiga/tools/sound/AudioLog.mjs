// The emulator's audio log (`audio <path>`, native/a500): a line a write, "frame line register value pc" (hex for
// the last three), read as events [cycle, register, value, pc] in time order.

const LINE_CYCLES = 454
const FRAME_LINES = 313

export class AudioLog {
  /** @param {string} text the log */
  constructor (text) {
    this.events = []
    for (const line of text.split('\n')) {
      const p = line.trim().split(' ')
      if (p.length < 5) continue
      const cycle = (Number(p[0]) * FRAME_LINES + Number(p[1])) * LINE_CYCLES
      this.events.push([cycle, parseInt(p[2], 16), parseInt(p[3], 16), parseInt(p[4], 16)])
    }
  }

  static get FRAME () { return LINE_CYCLES * FRAME_LINES }

  /** The cycle a frame starts at. */
  static frame (n) { return n * LINE_CYCLES * FRAME_LINES }
}
