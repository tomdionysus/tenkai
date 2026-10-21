// Droid speech (notes/droids.md section 6): the selected droid's report, typed out under the map (mode 1) or on
// the information screen (mode 2). The report builder makes a list of lines from the droid's state, health,
// power, morale, the last thing that happened to it and the aliens in its zone; the typist types each line out a
// character a tick and takes it back two at a time, with a "voice" at each space.
//
// The original keeps the list in a small block of memory (36 bytes: the current line, the typing counter,
// the read offset, the list, the six candidates) and can read past a shorter list into what an earlier one left
// there, so the block is kept here byte for byte. Both routines draw random numbers from the game's generator,
// in the drawing step of the tick: the map and information screens replace the station view there.
//
// Each tick the line is prepared as the original does (expanded and wrapped: common/ScreenText.ts) and left in
// `typed` (the glyph codes and the count) for src/Screens.ts to draw.

import { ScreenText } from './ScreenText.ts'
import type { TextContext } from './ScreenText.ts'
import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'

// Priorities (the original's tables; 255 = none, 128 = random chatter)
const BY_STATE = [3, 0, 6, 8, 255, 255, 0, 255, 8, 5, 6, 7, 8, 255, 255, 255, 255, 128] // By state
const BY_LEVEL = [5, 3, 2, 255] // Health, power or morale >> 6
const BY_CAUSE = [255, 7, 4, 4, 4, 7, 5] // By the last thing that happened
const BY_ALIENS = [255, 1, 2, 3] // By the aliens in the zone

// Offsets in the block
const CURRENT = 0 // word: the line being typed, -1 none
const COUNTER = 2 // byte: characters x 2, bit 7 while taking back
const OFFSET = 4 // word: read offset into the list, in bytes
const LIST = 6 // words: lines, ending -1
const CANDIDATES = 0x16 // six (priority, line) byte pairs

/** Who a report is about: a droid, or the officer as id 0. */
export interface Speaker {
  id: number
  model: number | null
  state: number
  stats: number[]
  cause: number
  /** Its zone and destination (an officer not yet in play has none). */
  zone: number | undefined
  e: number | undefined
}

/**
 * The line typed so far: its glyph codes (a Uint8Array, or after a restore the object JSON makes of one) and the
 * count (count + 1 characters are drawn).
 */
export interface TypedLine {
  glyphs: Record<number, number>
  count: number
}

/** What the speech asks of the game. */
export interface SpeechGame {
  /** The game's generator, next() giving 16 bits. */
  random: { next (): number }
  /** messages.json text */
  texts: string[]
  /** The word table (zone names). */
  words: string[]
  /** The word table as rewritten for the player's officer (optional: `words` without it). */
  word? (n: number): string | undefined
  sound (id: number, channel: number): void
  /** The voice's random pitch. */
  period (n: number): void
}

/** The report's state as plain data. */
export interface SpeechSnapshot {
  block: number[]
  droid: number | Copied<Speaker> | null
  shown: string
  typed: TypedLine | null
}

export class Speech {
  declare game: SpeechGame
  /** The original's block of memory, byte for byte. */
  declare block: Uint8Array
  declare droid: Speaker | null | undefined
  declare shown: string
  declare typed: TypedLine | null

  /**
   * @param game `random` (the game's generator, next() -> 16 bits), `sound(id, channel)`, `period(n)`
   *   (the voice's random pitch), `texts` (messages.json text), `words` (zone names)
   */
  constructor (game: SpeechGame) {
    this.game = game
    this.block = new Uint8Array(0x24)
    this.setWord(CURRENT, 0xffff)
    this.setWord(LIST, 0xffff)
    this.droid = null
    this.shown = ''
    // What the map or information screen draws this tick: { glyphs, count } (count + 1 characters), or null for nothing
    this.typed = null
  }

  /**
   * For a droid whose state has no report: the list emptied (current -1, offset 0, list -1), to
   * be built afresh on the next tick.
   */
  reset (droid: Speaker | null | undefined): void {
    this.droid = droid
    this.setWord(CURRENT, 0xffff)
    this.setWord(OFFSET, 0)
    this.setWord(LIST, 0xffff)
  }

  word (o: number): number {
    const v = (this.block[o] << 8) | this.block[o + 1]
    return v & 0x8000 ? v - 0x10000 : v
  }

  setWord (o: number, v: number): void {
    this.block[o] = (v >> 8) & 0xff
    this.block[o + 1] = v & 0xff
  }

  /**
   * The list for the selected `droid` ({ id, model, state, stats, cause, zone, e }, or the officer as
   * id 0), `aliens` the zone counts (2 per alien). `reason` 2 is the off-screen fight's call for a droid that has just shut
   * down: its last words.
   */
  build (droid: Speaker | null | undefined, aliens: number[], reason = 0): void {
    this.droid = droid
    const b = this.block
    this.setWord(CURRENT, 0xffff)
    if (reason === 2) {
      this.setWord(OFFSET, 0)
      if (droid && droid.state === 3) {
        this.setWord(LIST, 27)
        this.setWord(LIST + 2, 0xffff)
      } else this.setWord(LIST, 0xffff)
      return
    }
    const silence = (): void => {
      this.setWord(OFFSET, 0)
      this.setWord(LIST, 0xffff)
    }
    if (!droid || droid.state === undefined || droid.state === 0xff || !droid.stats[1]) return silence()
    const state = droid.state & 0x1f
    const p = BY_STATE[state] === undefined ? 255 : BY_STATE[state]
    if (p === 128) return this.chatter()
    if (p > 127) return silence()
    let c = CANDIDATES
    b[c++] = p
    b[c++] = 30 + state
    for (let i = 0; i < 3; i++) {
      const level = droid.stats[i] >> 6
      b[c++] = BY_LEVEL[level]
      b[c++] = 4 + 4 * i + level
    }
    const cause = droid.cause || 0
    b[c++] = BY_CAUSE[cause] === undefined ? 255 : BY_CAUSE[cause]
    b[c++] = 43 + cause
    droid.cause = 0
    let k = (droid.zone === undefined ? undefined : aliens[droid.zone]) || 0
    if (k) k = Math.min(3, (k + 8) >> 3)
    b[c++] = BY_ALIENS[k]
    b[c++] = 16 + k
    // Highest priority first, ties to the later candidate; each taken one is marked 255
    this.setWord(OFFSET, 0)
    let out = LIST
    for (;;) {
      let best = 0
      let at = -1
      for (let i = 0; i < 6; i++) {
        const pr = b[CANDIDATES + 2 * i] << 24 >> 24
        if (best > pr) continue
        best = pr
        at = i
      }
      if (at < 0) break
      this.setWord(out, b[CANDIDATES + 2 * at + 1])
      out += 2
      b[CANDIDATES + 2 * at] = 0xff
    }
    this.setWord(out, 0xffff)
  }

  // Out of control: four random lines (0-15; 0-12 for the cleaner and the doctor, larger ones & 7)
  chatter (): void {
    // (build has just set the droid)
    const d = this.droid as Speaker
    const limit = Number(d.model) >= 7 ? 13 : 16
    this.setWord(CURRENT, 0xffff)
    this.setWord(OFFSET, 0)
    for (let i = 0; i < 4; i++) {
      let r = this.game.random.next() & 15
      if (r >= limit) r &= 7
      this.setWord(LIST + 2 * i, r)
    }
    this.setWord(LIST + 8, 0xffff)
  }

  // The texts of the droid's group (by the class byte, 9 while out of control): the officer's (slot 0)
  // are the first table, a droid's model's 50 from 136, and the out-of-control 32 from 536
  source (n: number): string {
    // (asked only while there is a droid)
    const d = this.droid as Speaker
    const group = (d.state & 0x1f) === 0x11 ? 9 : d.id === 0 ? 0 : d.model
    return this.game.texts[group ? 136 + 50 * (group - 1) + n : n] || ''
  }

  // What the special characters of a text read: the droid's entity (its zone, destination, slot and model)
  context (cursor: boolean): TextContext {
    // (asked only while there is a droid)
    const d = this.droid as Speaker
    const word = (k: number): string | undefined => this.game.word ? this.game.word(k) : this.game.words[k]
    return { word, text: (k: number) => this.game.texts[k], slot: d.id, zone: d.zone, destination: d.e, cls: d.model, cursor }
  }

  // The line as a string, its words expanded
  line (n: number): string {
    return ScreenText.glyphString(ScreenText.expand(this.source(n), this.context(false)).glyphs)
  }

  voice (): void {
    this.game.sound(0x84 + (this.game.random.next() & 3), 3)
    this.game.period(this.game.random.next() & 0x30)
  }

  /**
   * The typist, once a tick on the map (mode 1) or information (mode 2) screen. `viewing` is View Droid (which
   * silences the voice); `aliens` the zone counts for the rebuilds. Sets `typed`, the glyphs to draw and
   * their count (count + 1 characters are drawn), wrapped at 33 characters on the map and 24 on the information
   * screen, and `shown`, the same as a string.
   */
  tick (mode: number, viewing: boolean, aliens: number[]): void {
    this.typed = null
    if (!this.droid) return
    const b = this.block
    if (this.word(CURRENT) < 0) {
      const offset = this.word(OFFSET)
      const n = LIST + offset < CANDIDATES + 12 ? this.word(LIST + offset) : -1
      if (n < 0) {
        this.build(this.droid, aliens)
        return
      }
      this.setWord(OFFSET, offset + 2)
      this.setWord(CURRENT, n)
      b[COUNTER] = 0
      if (!viewing) this.voice()
    }
    // Expanded with the cursor on, then wrapped: the line being typed, kept for the drawing even if it ends now
    const { glyphs, cut } = ScreenText.expand(this.source(this.word(CURRENT)), this.context(true))
    if (cut) b[COUNTER] = 0x80
    ScreenText.wrap(glyphs, mode === 1 ? 33 : 24)
    let c = b[COUNTER]
    if (!(c & 0x80)) {
      c += 2
      if (c > 127) c = 0xff
    } else {
      c = (c & 0x7f) - 4
      if (c < 0) {
        // The line is done: the list is built again (fresh values), keeping the place in it
        const offset = this.word(OFFSET)
        this.build(this.droid, aliens)
        this.setWord(OFFSET, offset)
        c = 0
      } else c |= 0x80
    }
    b[COUNTER] = c
    // The map or information screen draws count + 1 characters; the voice sounds while typing
    // when the last one drawn is a space (-1(a1) after the drawing)
    const count = (c & 0x7f) >> 1
    this.typed = { glyphs, count }
    const all = ScreenText.glyphString(glyphs)
    let shown = ''
    for (let i = 0, k = 0; i < all.length && k <= count; i++) {
      shown += all[i]
      if (all[i] !== '\n') k++
    }
    this.shown = shown
    if (!(c & 0x80) && ScreenText.lastRead(glyphs, count, mode !== 1) === ScreenText.SPACE && !(mode === 1 && viewing)) this.voice()
  }

  /** The report's state as plain data: the original's memory block, who it is about (a droid by its id), what is typed. */
  snapshot (): SpeechSnapshot {
    const d = this.droid
    return { block: Array.from(this.block), droid: d ? (d.id ? d.id : Snapshot.copy(d)) : null, shown: this.shown, typed: Snapshot.clone(this.typed) }
  }

  /** Puts the report back as a snapshot says; `droid(id)` finds a droid. */
  restore (s: SpeechSnapshot, droid: (id: number) => Speaker | null | undefined): void {
    this.block = Uint8Array.from(s.block)
    this.droid = s.droid === null ? null : typeof s.droid === 'number' ? droid(s.droid) : Snapshot.clone(s.droid)
    this.shown = s.shown
    this.typed = Snapshot.clone(s.typed)
  }
}
