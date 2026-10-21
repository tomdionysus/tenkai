// The original's text preparation for the map and information screens (notes/screens.md section 6): one
// routine turns a text into glyph codes in the glyph buffer, expanding the word references and the four special
// characters; another wraps it; the small font's and the large font's routines read it, a count of characters at
// a time. The speech (common/Speech.ts) and the screens (src/Screens.ts) share these.

// Glyph codes: 0-9 the digits, $0A-$23 the letters, then these
const SPACE = 0x24
const NEWLINE = 0x48
const CURSOR = 0x26
const END = 0xff
// The glyph buffer: 96 longs, filled with $FF before each text
const SIZE = 384
// ASCII to glyph (the original's map, 96 bytes): '#' a new line, '.' $25, "'" $27, '_' $28, '?' $29, anything else unknown a
// space
const MAP = new Uint8Array(96).fill(SPACE)
MAP[0x23] = NEWLINE
MAP[0x27] = 0x27
MAP[0x2e] = 0x25
MAP[0x3f] = 0x29
MAP[0x5f] = 0x28
for (let i = 0; i < 10; i++) MAP[0x30 + i] = i
for (let i = 0; i < 26; i++) MAP[0x41 + i] = 10 + i

/** What a text's special characters read: the selected slot's entity, and the word and text tables. */
export interface TextContext {
  word (n: number): string | undefined
  text (n: number): string | undefined
  slot: number
  zone: number | undefined
  destination: number | undefined
  cls: number | null
  cursor?: boolean
}

export class ScreenText {
  static readonly SPACE = SPACE
  static readonly NEWLINE = NEWLINE
  static readonly CURSOR = CURSOR
  static readonly END = END

  /**
   * `text` (messages.json form: `{n}` is word n, the original's byte $80 + n) to glyph codes. The special
   * characters read the selected slot's entity (`context`):
   *
   *   '*' its zone's word (from the slot's entity record): zones above 34 are the shuttle cars (35-38, word $44) and the
   *       outside (zone + 32)
   *   '+' its destination's word (+$E); when the destination is its zone (+3) while the typing cursor is on (the
   *       speech only), the whole text is emptied ($FF at its start) and the typing counter set to $80, so the
   *       line is taken back at once: `cut`
   *   ',' the slot's number word ($A5 + slot - $80 = word 37 + slot: ZERO, ONE, ...)
   *   '-' the model's name, text class - 1 of the screens' table
   *
   * @param text
   * @param context { word(n), text(n), slot, zone, destination, cls, cursor }
   * @returns glyphs ends with $FF (the buffer is 384 bytes of $FF)
   */
  static expand (text: string | undefined, context: TextContext): { glyphs: Uint8Array, cut: boolean } {
    const glyphs = new Uint8Array(SIZE).fill(END)
    let at = 0
    let cut = false
    const put = (g: number): void => {
      if (at < SIZE) glyphs[at] = g
      at++
    }
    const run = (s: string | undefined | null, depth: number): void => {
      if (depth > 8 || s === undefined || s === null) return
      for (let i = 0; i < s.length; i++) {
        const ch = s[i]
        if (ch === '{') {
          const close = s.indexOf('}', i)
          const n = Number(s.slice(i + 1, close))
          i = close
          // $FF ends the whole text
          if (n === 0x7f) return
          run(context.word(n), depth + 1)
        } else if (ch === '*') {
          let z = context.zone
          if (z !== undefined && z > 0x22) z = z <= 0x26 ? 0x44 : z + 0x20
          // (no zone reads as no word)
          run(context.word(z as number), depth + 1)
        } else if (ch === '+') {
          if (context.destination === context.zone && context.cursor) {
            glyphs[0] = END
            cut = true
          }
          run(context.word(context.destination as number), depth + 1)
        } else if (ch === ',') {
          run(context.word(0x25 + context.slot), depth + 1)
        } else if (ch === '-') {
          run(context.text(Number(context.cls) - 1), depth + 1)
        } else {
          const c = ch.charCodeAt(0)
          put(c < 96 ? MAP[c] : SPACE)
        }
      }
    }
    run(text, 0)
    return { glyphs, cut }
  }

  /**
   * Look `width` characters on (33 on the map, 24 on the information screen); if the text has not ended
   * there, the last space at or before that point becomes a line break and the search goes on from it.
   */
  static wrap (glyphs: Uint8Array, width: number): Uint8Array {
    let a = 0
    for (;;) {
      a += width
      if (a >= SIZE || glyphs[a] === END) return glyphs
      while (a >= 0 && glyphs[a] !== SPACE) a--
      if (a < 0) return glyphs
      glyphs[a] = NEWLINE
    }
  }

  /**
   * What the drawing routines leave just behind their read pointer (the byte before the pointer): the last character
   * drawn when the count (count + 1 characters, line breaks not counted) runs out, or the end marker when the text
   * ends first. The speech's voice sounds when it is a space. `large`: the large font stops at any byte of $80 or
   * more, the small font only at $FF.
   */
  static lastRead (glyphs: Uint8Array, count: number, large = false): number {
    let n = count
    for (let i = 0; i < SIZE; i++) {
      const c = glyphs[i]
      if (large ? c >= 0x80 : c === END) return c
      if (c === NEWLINE) continue
      if (--n === -1) return c
    }
    return END
  }

  /** The glyphs as a string, for logs and tests (a line break as '\n'). */
  static glyphString (glyphs: Iterable<number>): string {
    const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ .\x7f\'_?'
    let s = ''
    for (const c of glyphs) {
      if (c === END) break
      s += c === NEWLINE ? '\n' : chars[c] || ' '
    }
    return s
  }
}
