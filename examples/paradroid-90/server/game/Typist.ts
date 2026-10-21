// Text typed a letter at a time for a thing on the screen (its owner): each call follows the text's control codes to
// its next letter and makes that letter, flying in by its entrance, straight after the owner. The typewriters and the
// screens that type for themselves use it.

import { Letter } from './Letter.ts'
import { Frames } from './Frames.ts'
import type { Thing } from './Thing.ts'
import type { Things } from './Things.ts'
import type { Named } from '../../common/Named.ts'
import type { Animation } from '../../common/Animation.ts'
import type { TextSource } from '../../common/TextReader.ts'
import type { Printing } from './types.ts'

/** The letters' entrances: the animation lists, and each entrance's list by the hook's entry. */
export interface Entrances {
  animations: Named<Animation>
  names: Record<string, string>
}

/** The options of a {@link Typist}. */
export interface TypistOptions {
  owner: Thing
  text: Printing
  things: Things
  entrances: Entrances
  x?: number
  y?: number
  shadowed?: boolean
}

const HOOK_STEP = 2 // a hook chooses the entrance at twice its number in the entrances' table (two places an entry)

export class Typist {
  declare owner: Thing
  declare shadowed: boolean
  declare text: Printing
  declare things: Things
  declare entrances: Entrances
  declare x: number
  declare y: number
  declare source: TextSource | null
  declare at: number
  declare hook: number

  /**
   * @param options
   * @param options.owner what types (the letters follow it in the turns)
   * @param options.text the printing: { cursor (TextCursor), reader (TextReader), store (Texts) }
   * @param options.things
   * @param options.entrances the letters' entrances: { animations, names (the list by the hook's entry) }
   * @param options.x where it starts on the screen
   * @param options.y
   * @param options.shadowed whether its letters come in with a shadow
   */
  constructor ({ owner, text, things, entrances, x = 0, y = 0, shadowed = false }: TypistOptions) {
    this.owner = owner
    this.shadowed = shadowed
    this.text = text
    this.things = things
    this.entrances = entrances
    this.x = x
    this.y = y
    this.source = null
    this.at = 0
    this.hook = 0
  }

  /** The text to type (by name), from its start. */
  from (name: string): void {
    this.source = this.text.store.source(name)
    this.at = 0
  }

  /** One letter of the text (its control codes on the way followed); true at the text's end. */
  letter (): boolean {
    const cursor = this.text.cursor
    cursor.x = this.x
    cursor.y = this.y
    let p = this.at
    let ended = false
    for (;;) {
      // A text is given (`from`) before its letters are typed
      const { op, values, next } = this.text.reader.next(this.source as TextSource, p)
      if (op === 'end') { ended = true; break }
      p = next
      if (op === 'hook') {
        this.hook = values[0] * HOOK_STEP
        continue
      }
      if (op !== 'letter') {
        cursor.run(op, values)
        continue
      }
      const code = values[0]
      const x = cursor.signedX
      const y = cursor.signedY
      this.x = x
      this.y = y
      const glyph = cursor.fontRecord().glyph(code)
      if (!glyph) break
      this.x = this.x + glyph.width + cursor.spacing
      this.things.addAfter(this.owner, new Letter({ code, x: x + glyph.x, y, entrance: this.entrance(), things: this.things, shadowed: this.shadowed }))
      break
    }
    this.at = p
    return ended
  }

  // A letter's entrance, by the hook
  entrance (): Frames {
    const { animations, names } = this.entrances
    const entry = ((this.hook << 16) >> 16) / HOOK_STEP
    const list = names[entry]
    if (!list) throw new Error('no letters\' entrance at the hook\'s entry ' + entry)
    return new Frames({ animations, list })
  }
}
