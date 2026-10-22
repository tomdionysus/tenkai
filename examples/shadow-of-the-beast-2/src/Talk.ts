import type { Ram } from './Ram.ts'

/** What the talk reaches outside the original's memory. */
export interface TalkWorld {
  /** A routine of the original's that an answer or an offer runs (the people's code), given the person's slot and
   * where the talk reads on (A2): where to read on instead */
  routine (address: number, person: number, next: number): number
  /** The hero hurt (F10 hurts him by all his energy) */
  hurt (damage: number): void
}

/** The keys the talk takes, by the browser's codes: the original's (A asks, O offers what is in hand, S shows the
 * money and the score, Escape takes the message away, F10 gives up), and while a question is typed, its letters,
 * space, the digits, Return and Backspace. */
const TYPED: Record<string, string> = { Space: ' ' }
for (let c = 65; c <= 90; c++) TYPED['Key' + String.fromCharCode(c)] = String.fromCharCode(c)
const DIGITS: Record<string, string> = {}
for (let d = 0; d <= 9; d++) DIGITS['Digit' + d] = String(d)

/**
 * The text window and talking to people ($27A6, $302C, $2B28, $2B58), over the original's memory so that whatever
 * there asks for a message (the creatures, the sprite object, the places) is shown as the original shows it. A
 * message is up to two lines of capitals (`notes/talk.md`); the window fades in, holds it 250 frames and fades out.
 * Asking (A) finds the nearest person who talks, within their box, and shows their greeting; a greeting that asks
 * for an answer takes a typed line, which is searched for each of the person's words in turn: the first found
 * gives the answer (a routine and a message, then perhaps more). Offering (O) gives the item in hand to the nearest
 * person who takes things.
 */
export class Talk {
  /** The original's variables */
  static readonly TYPING = 0x3c7
  static readonly DIGITS_ONLY = 0x3c8
  /** The window opening (1), closing (-1), or neither */
  static readonly WINDOW = 0x3c9
  /** What is asked of the talk next, once the window is closed */
  static readonly REQUEST = 0x3ca
  static readonly OFFERED = 0x3cb
  /** Frames left to show the message */
  static readonly SHOWN = 0x3cc
  /** The window's colours' place in their fade (bytes: 0 shown, $16 black) */
  static readonly FADE = 0x3ce
  static readonly TYPED = 0x3d0
  static readonly PERSON = 0x3de
  static readonly MESSAGE = 0x3e6
  static readonly LATER = 0x3ea
  static readonly LATER_WAIT = 0x3ee
  static readonly CURSOR = 0x3f0
  static readonly CURSOR_START = 0x3f2
  static readonly LINE = 0x3f4
  static readonly BLINK = 0x3f5
  static readonly BLINK_WAIT = 0x3f6
  /** Whom the nearest person is looked for among: 0 those who talk, 1 those who take things, -1 anyone */
  static readonly WHO = 0x3f7
  static readonly LONGEST = 0x3f8
  static readonly IN_HAND = 0x356
  /** The keyboard's byte as it comes (the goblins' chief reads it), for the keys that ask, offer and show the score */
  static readonly KEY = 0xbb7
  static readonly RAW: Record<string, number> = { KeyA: 0xbf, KeyO: 0xcf, KeyS: 0xbd }
  static readonly CAMERA_X = 0x2be
  static readonly CAMERA_Y = 0x2c0
  static readonly PLACE = 0x2c9
  static readonly FACING = 0x2d9
  static readonly SLOTS = 0x466
  static readonly SLOT_SIZE = 0x7a
  static readonly SLOT_COUNT = 12
  /** The place messages' table ($308C: one entry, 20 bytes) */
  static readonly PLACE_MESSAGES = 0x308c
  static readonly PLACE_MESSAGE_COUNT = 1
  /** The program's own messages and answers */
  static readonly NO_ONE_HERE = 0x2d2a
  static readonly NOT_WANTED = 0x2d22
  static readonly NOT_UNDERSTOOD = 0x2d54
  static readonly NO_LIFE = 0x2d6f
  static readonly SCORE = 0x2976
  /** Frames a message is shown, a later message waits, and the cursor shows or hides */
  static readonly SHOW_FRAMES = 0xfa
  static readonly LATER_FRAMES = 0xc8
  static readonly BLINK_FRAMES = 0x16
  /** The window's lines, a character a column */
  static readonly COLUMNS = 36
  /** The cursor's glyph */
  static readonly CURSOR_GLYPH = ':'

  declare ram: Ram
  declare world: TalkWorld
  /** The window's two lines */
  declare lines: string[][]
  /** Keys pressed, taken one a frame */
  declare keys: string[]

  constructor ({ ram, world }: { ram: Ram, world: TalkWorld }) {
    this.ram = ram
    this.world = world
    this.lines = [Talk.blank(), Talk.blank()]
    this.keys = []
  }

  static blank (): string[] {
    return new Array(Talk.COLUMNS).fill(' ')
  }

  /** A key pressed (a KeyboardEvent's code). */
  key (code: string): void {
    this.keys.push(code)
  }

  /** Whether a question is being typed. */
  get typing (): boolean { return this.ram.b(Talk.TYPING) !== 0 }

  /** The window's lines as text. */
  get text (): string[] { return this.lines.map((l) => l.join('')) }

  /** Where the window's colours are in their fade: 0 shown to 11 black. */
  get fade (): number { return Math.max(0, this.ram.sw(Talk.FADE)) >> 1 }

  /** A frame of play: the keys, the place's messages, the cursor, the window. */
  frame (): void {
    this.keyed()
    this.placeMessages()
    this.cursor()
    this.step()
  }

  /** The key pressed first, if the talk takes it now ($27A6); one a frame. */
  keyed (): void {
    const r = this.ram
    const code = this.keys[0]
    if (code === undefined) return
    if (code === 'F10') {
      this.keys.shift()
      this.world.hurt(0x50)
      return
    }
    if (code === 'Escape') {
      this.keys.shift()
      if (r.sb(Talk.WINDOW) >= 0 && r.w(Talk.SHOWN)) {
        this.close()
        r.setB(Talk.TYPING, 0)
      }
      r.setB(Talk.REQUEST, 0)
      return
    }
    if (this.typing) {
      this.keys.shift()
      this.type(code)
      return
    }
    // While the window opens or closes, the key waits
    if (r.b(Talk.WINDOW)) return
    this.keys.shift()
    r.setB(Talk.KEY, Talk.RAW[code] ?? 0)
    if (code === 'KeyA') this.ask()
    else if (code === 'KeyO') this.offer()
    else if (code === 'KeyS') this.say(Talk.SCORE, 3)
  }

  /** The window closed, and nothing typed. */
  close (): void {
    this.ram.setW(Talk.SHOWN, 0)
    this.ram.setB(Talk.WINDOW, 0xff)
  }

  /** A creature's message, once the hero is within its box ($622E): asked for, the window taken away first. */
  static near (r: Ram, slot: number): void {
    const message = r.l(slot + 0x1e)
    if (!message || !Talk.reach(r, slot).near) return
    r.setL(Talk.PERSON, slot)
    r.setL(Talk.MESSAGE, message)
    r.setL(slot + 0x1e, 0)
    r.setW(Talk.SHOWN, 0)
    r.setB(Talk.TYPING, 0)
    r.setB(Talk.WINDOW, 0xff)
    r.setB(Talk.REQUEST, 3)
  }

  /** A message asked for, the window closed first if it shows one ($2952, $3064). */
  say (message: number, request: number): void {
    const r = this.ram
    r.setL(Talk.MESSAGE, message)
    if (r.w(Talk.SHOWN)) this.close()
    r.setB(Talk.REQUEST, request)
    r.setB(Talk.TYPING, 0)
  }

  /** A (asking, $2898). */
  ask (): void {
    const r = this.ram
    r.setB(Talk.WHO, 0)
    if (r.b(Talk.REQUEST)) return
    if (r.w(Talk.SHOWN) || r.b(Talk.WINDOW)) this.close()
    r.setB(Talk.REQUEST, 1)
  }

  /** O (offering the item in hand, $28C2). */
  offer (): void {
    const r = this.ram
    r.setB(Talk.WHO, 1)
    const person = this.nearest()
    if (person === null) {
      this.finish(5)
      return
    }
    r.setL(Talk.PERSON, person)
    let a = r.l(person + 0x72)
    const routine = r.l(a)
    a += 4
    if (routine === 1) {
      r.setL(Talk.MESSAGE, a)
      this.finish(6)
      return
    }
    if (routine !== 0) a = this.world.routine(routine, person, a)
    const count = r.w(a)
    a += 2
    if (count === 0) {
      r.setL(Talk.MESSAGE, a)
      this.finish(6)
      return
    }
    const item = r.b(Talk.IN_HAND)
    if (!item) return
    for (let i = 0; i < count; i++, a += 6) {
      if (r.w(a) !== item) continue
      r.setB(Talk.OFFERED, item)
      r.setL(Talk.MESSAGE, r.l(a + 2))
      this.finish(7)
      return
    }
    r.setL(Talk.MESSAGE, Talk.NOT_WANTED)
    this.finish(7)
  }

  /** A request made, the window closed if it shows a message ($2930). */
  finish (request: number): void {
    const r = this.ram
    r.setB(Talk.REQUEST, request)
    if (r.w(Talk.SHOWN)) this.close()
    r.setB(Talk.TYPING, 0)
  }

  /** A key while a question is typed ($2E0A). */
  type (code: string): void {
    const r = this.ram
    if (code === 'Enter') {
      r.setB(Talk.TYPING, 0)
      r.setB(Talk.WINDOW, 0xff)
      r.setW(Talk.SHOWN, 0)
      r.setB(Talk.REQUEST, 2)
      return
    }
    if (code === 'Backspace') {
      if (r.w(Talk.CURSOR) === r.w(Talk.CURSOR_START)) return
      this.put(' ')
      r.setW(Talk.CURSOR, r.w(Talk.CURSOR) - 1)
      r.setW(Talk.SHOWN, Talk.SHOW_FRAMES)
      return
    }
    const c = (r.b(Talk.DIGITS_ONLY) ? DIGITS : TYPED)[code]
    if (c === undefined) return
    const n = r.w(Talk.CURSOR) - r.w(Talk.CURSOR_START)
    if (n > r.b(Talk.LONGEST)) return
    r.setB(Talk.TYPED + n, c.charCodeAt(0))
    this.put(c)
    r.setW(Talk.CURSOR, r.w(Talk.CURSOR) + 1)
    r.setW(Talk.SHOWN, Talk.SHOW_FRAMES)
  }

  /** A character at the cursor ($2EF8). */
  put (c: string): void {
    const line = this.lines[this.ram.b(Talk.LINE) ? 1 : 0]
    const at = this.ram.w(Talk.CURSOR)
    if (at < Talk.COLUMNS) line[at] = c
  }

  /** The place's messages ($302C): shown while the camera is in their place, facing their way. */
  placeMessages (): void {
    const r = this.ram
    for (let i = 0; i < Talk.PLACE_MESSAGE_COUNT; i++) {
      const e = Talk.PLACE_MESSAGES + i * 20
      const x = r.sw(Talk.CAMERA_X)
      const y = r.sw(Talk.CAMERA_Y)
      if (r.w(e) !== r.b(Talk.PLACE)) continue
      if (x < r.sw(e + 2) || x > r.sw(e + 4) || y < r.sw(e + 6) || y > r.sw(e + 8)) continue
      const facing = r.sw(e + 10)
      if (facing >= 0 && facing !== r.b(Talk.FACING)) return
      this.say(e + 12, 3)
    }
  }

  /** The cursor shown and hidden in turn while a question is typed ($2B28). */
  cursor (): void {
    const r = this.ram
    if (!this.typing) return
    const shown = r.b(Talk.BLINK) !== 0
    const wait = r.b(Talk.BLINK_WAIT) - 1
    if (wait === 0) {
      r.setB(Talk.BLINK_WAIT, Talk.BLINK_FRAMES)
      r.setB(Talk.BLINK, shown ? 0 : 0xff)
    } else {
      r.setB(Talk.BLINK_WAIT, wait)
    }
    this.put(shown ? Talk.CURSOR_GLYPH : ' ')
  }

  /** The window's frame ($2B58): a later message, the window opening or closing, a message's time, a request. */
  step (): void {
    const r = this.ram
    const later = r.b(Talk.LATER_WAIT)
    if (later) {
      r.setB(Talk.LATER_WAIT, later - 1)
      if (later === 1) {
        r.setB(Talk.WHO, 0xff)
        const person = this.nearest()
        if (person !== null && person === r.l(Talk.PERSON)) {
          r.setL(Talk.MESSAGE, r.l(Talk.LATER))
          if (r.w(Talk.SHOWN)) this.close()
          r.setB(Talk.REQUEST, 3)
          r.setB(Talk.TYPING, 0)
        }
      }
    }
    const window = r.sb(Talk.WINDOW)
    if (window > 0) {
      const fade = r.sw(Talk.FADE) - 2
      r.setW(Talk.FADE, fade)
      if (fade < 0) r.setB(Talk.WINDOW, 0)
      return
    }
    if (window < 0) {
      const fade = r.sw(Talk.FADE) + 2
      if (fade < 0x16) {
        r.setW(Talk.FADE, fade)
      } else {
        r.setW(Talk.FADE, 0x16)
        r.setB(Talk.WINDOW, 0)
      }
      return
    }
    const shown = r.w(Talk.SHOWN)
    if (shown) {
      r.setW(Talk.SHOWN, shown - 1)
      if (shown === 1) {
        r.setB(Talk.WINDOW, 0xff)
        r.setB(Talk.TYPING, 0)
      }
      return
    }
    const request = r.b(Talk.REQUEST)
    r.setB(Talk.REQUEST, 0)
    if (request === 1 || request === 4) {
      const person = this.nearest()
      if (person === null) {
        this.show(Talk.NO_LIFE)
        return
      }
      r.setL(Talk.PERSON, person)
      this.answer(r.l(person + (r.b(Talk.WHO) ? 0x72 : 0x22)))
    } else if (request === 2) {
      this.match()
    } else if (request === 3 || request === 7) {
      this.answer(r.l(Talk.MESSAGE))
    } else if (request === 5) {
      this.show(Talk.NO_LIFE)
    } else if (request === 6) {
      const a = r.l(Talk.MESSAGE)
      r.setL(Talk.MESSAGE, a + 4)
      this.show(r.l(a))
    }
  }

  /** An answer: its routine run (none for 0 or 1), its message shown, the next answer after it ($2C24). */
  answer (a: number): void {
    const r = this.ram
    const routine = r.l(a)
    let next = a + 4
    if (routine > 1) next = this.world.routine(routine, r.l(Talk.PERSON), next)
    const message = r.l(next)
    r.setL(Talk.MESSAGE, next + 4)
    this.show(message)
  }

  /** The typed line searched for the person's words ($2C9A), the person still there. */
  match (): void {
    const r = this.ram
    const person = r.l(Talk.PERSON)
    if (!this.near(person)) {
      this.show(Talk.NO_ONE_HERE)
      return
    }
    let a = r.l(Talk.MESSAGE)
    const count = r.w(a)
    a += 2
    const typed: number[] = []
    for (let i = 0; i < r.w(Talk.CURSOR) - r.w(Talk.CURSOR_START); i++) typed.push(r.b(Talk.TYPED + i))
    for (let i = 0; i < count; i++, a += 8) {
      const word = r.l(a)
      const length = r.b(word)
      for (let start = 0; start + length <= typed.length; start++) {
        let k = 0
        while (k < length && typed[start + k] === r.b(word + 1 + k)) k++
        if (k === length) {
          this.answer(r.l(a + 4))
          return
        }
      }
    }
    this.show(Talk.NOT_UNDERSTOOD)
  }

  /** A message shown ($2F28): its lines; a flag before it may hold a later message, or ask for a typed line. */
  show (message: number): void {
    const r = this.ram
    r.setB(Talk.WINDOW, 1)
    r.setW(Talk.SHOWN, Talk.SHOW_FRAMES)
    this.lines = [Talk.blank(), Talk.blank()]
    let a = message
    const flag = r.sb(a)
    if (flag < 0) a++
    let line = 0
    let column = 0
    for (;;) {
      const c = r.sb(a++)
      if (c === 0) break
      if (c < 0) {
        if (line === 1) break
        line = 1
        column = 0
        continue
      }
      if (column < Talk.COLUMNS) this.lines[line][column] = String.fromCharCode(c)
      column++
    }
    if (flag === -2) {
      r.setL(Talk.LATER, r.l(Talk.MESSAGE))
      r.setB(Talk.LATER_WAIT, Talk.LATER_FRAMES)
    } else if (flag < 0) {
      // A question: typed after the message, on its second line when the first is long
      if (column >= 0x18) {
        line = 1
        column = 0
      } else {
        column++
      }
      r.setB(Talk.TYPING, 1)
      r.setB(Talk.DIGITS_ONLY, (flag + 1) & 0xff)
      r.setW(Talk.CURSOR, column)
      r.setW(Talk.CURSOR_START, column)
      r.setB(Talk.BLINK_WAIT, 1)
      r.setB(Talk.LONGEST, 10)
    }
    r.setB(Talk.LINE, line)
  }

  /** Whether a slot's person is within their box of the camera ($2AC6), and how far off they are. */
  reach (slot: number): { near: boolean, dx: number, dy: number } {
    return Talk.reach(this.ram, slot)
  }

  /** Whether a slot's person is within their box of the camera ($2AC6), and how far off they are. */
  static reach (r: Ram, slot: number): { near: boolean, dx: number, dy: number } {
    if (!r.w(slot) || !r.w(slot + 0x1a)) return { near: false, dx: 0, dy: 0 }
    let dx = (r.sw(slot) + r.sw(slot + 4) * 4 - r.sw(Talk.CAMERA_X)) << 16 >> 16
    if (dx < 0x190) dx = 0x320 - dx
    dx -= 0x190
    let dy = (r.sw(slot + 2) + (r.w(slot + 6) >> 1) - r.sw(Talk.CAMERA_Y)) << 16 >> 16
    if (dy < 0x68) dy = 0xd0 - dy
    dy -= 0x68
    return { near: dx <= r.sw(slot + 0x1a) && dy <= r.sw(slot + 0x1c), dx, dy }
  }

  near (slot: number): boolean {
    return this.reach(slot).near
  }

  /** The nearest person within their box ($2C5A) among those asked for ($3F7), or null. */
  nearest (): number | null {
    const r = this.ram
    const who = r.sb(Talk.WHO)
    let best = 0x7fffffff
    let found: number | null = null
    for (let i = 0; i < Talk.SLOT_COUNT; i++) {
      const slot = Talk.SLOTS + i * Talk.SLOT_SIZE
      const { near, dx, dy } = this.reach(slot)
      if (!near) continue
      if (who === 0 && !r.l(slot + 0x22)) continue
      if (who > 0 && !r.l(slot + 0x72)) continue
      const d = (dx & 0xffff) * (dx & 0xffff) + (dy & 0xffff) * (dy & 0xffff)
      if (d > best) continue
      best = d
      found = slot
    }
    return found
  }
}
