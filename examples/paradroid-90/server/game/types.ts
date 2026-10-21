// The shapes the game's server side shares among its classes: a thing's behaviour over its turns, a box among the
// walls, a look, the text a player prints with.

import type { TextCursor } from '../../common/TextCursor.ts'
import type { TextReader } from '../../common/TextReader.ts'
import type { Texts } from '../../common/Texts.ts'
import type { NumberText } from '../../common/NumberText.ts'

/** What something does over its turns: a generator yielding at each turn's end, returning what it came to. */
export type Turns<Result = void> = Generator<void, Result, unknown>

/** A box among the walls: across `left` to `right`, down `top` to `bottom`, from a thing's place. */
export interface MoveBox {
  left: number
  right: number
  top: number
  bottom: number
}

/** A view's top line on the deck. */
export interface ViewLine {
  y: number
}

/** The printing: the cursor, the texts' decoder, and the texts. */
export interface Printing {
  cursor: TextCursor
  reader: TextReader
  store: Texts
}

/** The texts the screens write into and print with. */
export interface ScreenTexts {
  store: Texts
  numbers: NumberText
  cursor: TextCursor
}

/** One of a console's screens: it runs until fire. */
export interface ConsoleScreen {
  show (): Turns
}

/** A thing's picture as the furniture and decorations give it. */
export interface Look {
  draw?: number
  frameBase?: number
  depth?: number
  offset?: number
  step?: number
  idle?: string
  pictures?: string
}
