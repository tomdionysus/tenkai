// What a Mentat says, as the original says it (OpenDUNE's GUI_Mentat_SplitText and the text steps of
// GUI_Mentat_Loop): the text split into sentences of up to three lines of 304 pixels, each shown for 4 GUI ticks a
// character with the mouth moving, then held for half as long again in silence before the next; a click goes on to
// the next sentence at once. After the last, the next click or pause clears the text: the Mentat has finished.

import type { IndexedFont } from '../../../index.ts'

/** The options of a {@link MentatSpeech}. */
export interface MentatSpeechOptions {
  text: string
  font: IndexedFont
  spacing?: number
}

export class MentatSpeech {
  /** The sentences, each its lines */
  declare sentences: string[][]
  declare next: number
  /** The sentence showing (its lines), or null */
  declare showing: string[] | null
  declare mode: number
  declare due: number
  declare delay: number
  declare last: boolean
  declare finished: boolean
  declare started: boolean

  /**
   * @param options
   * @param options.text
   * @param options.font Its letters' widths
   * @param options.spacing Pixels between letters (the font's drawing)
   */
  constructor ({ text, font, spacing = 0 }: MentatSpeechOptions) {
    this.sentences = MentatSpeech.split(text, MentatSpeech.WIDTH, (c) => font.measure(c, spacing))
    this.next = 0
    /** The sentence showing (its lines), or null */
    this.showing = null
    this.mode = MentatSpeech.PAUSING
    this.due = 0
    this.delay = 0
    this.last = false
    this.finished = this.sentences.length === 0
    this.started = false
  }

  static get WIDTH () { return 304 }
  static get TICKS_A_LETTER () { return 4 }
  // The face's modes while speaking (MentatFace's)
  static get STILL () { return 0 }
  static get SPEAKING () { return 1 }
  static get PAUSING () { return 2 }

  /**
   * The text in sentences, each a list of lines: letters are taken while the line is narrower than the width and
   * until a sentence's end (. ! ?) or a line break; a line that reaches the width goes back to its last space; a
   * sentence ends at its stop or after three lines.
   */
  static split (text: string, maxWidth: number, width: (c: string) => number): string[][] {
    const s = [...String(text || ''), '\0']
    const ends = '.!?\0\r'
    let p = 0
    let height = 0
    let count = 0
    while (s[p] !== '\0') {
      let w = 0
      while (w < maxWidth && !ends.includes(s[p])) w += width(s[p++])
      if (w >= maxWidth) while (p > 0 && s[p] !== ' ') w -= width(s[p--])
      height++
      if ((s[p] !== '\0' && '.!?\r'.includes(s[p])) || height >= 3) {
        while (s[p] !== '\0' && ' .!?\r'.includes(s[p])) p++
        if (s[p] !== '\0') s[p - 1] = '\0'
        height = 0
        count++
        continue
      }
      if (s[p] === '\0') {
        count++
        height = 0
        continue
      }
      s[p++] = '\r'
    }
    return s.join('').split('\0').slice(0, count).map((sentence) => sentence.split('\r'))
  }

  /** One GUI tick; `key` when the player clicked. */
  tick (now: number, key: boolean): void {
    if (this.finished) return
    if (!this.started) {
      this.started = true
      key = true
    }
    // (At its time: stepping a tick at a time lands on it exactly, where a strict comparison would pause again)
    if (this.mode === MentatSpeech.PAUSING && this.due <= now) key = true
    if (key && this.last) {
      this.showing = null
      this.mode = MentatSpeech.STILL
      this.finished = true
      return
    }
    if (key) {
      if (this.next < this.sentences.length) {
        this.showing = this.sentences[this.next++]
        this.mode = MentatSpeech.SPEAKING
        this.delay = this.showing.join('\r').length * MentatSpeech.TICKS_A_LETTER
        this.due = now + this.delay
        if (this.next === this.sentences.length) this.last = true
      }
      return
    }
    if (this.mode === MentatSpeech.STILL || this.due > now) return
    this.mode = MentatSpeech.PAUSING
    this.due += this.delay + Math.floor(this.delay / 2)
  }
}
