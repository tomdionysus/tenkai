/**
 * Laid-out text by name, as old games keep their windows' words: each block a list of items run in order (texts and
 * values at their places, numbers in so many places, changes of colour, centring and wrapping, a pen for the plain
 * strings, flags that stop or skip the rest), drawn with an {@link IndexedText}. The game gives the values by name
 * when it draws a block, so one block serves every state of its window.
 *
 * A block: `{ x, y, width, items, centreShift, wrapIndent }`. Centred lines are centred in the block's width from
 * its x (moved right by `centreShift`); wrapped ones wrap at the width less the `margin` and the `wrapIndent`.
 * Its items, by `op`:
 *
 * | op | |
 * |---|---|
 * | `colour` `{ colour }` | the colour from here on (the block starts in `startColour`) |
 * | `centre` `{ on }`, `wrap` `{ on }` | centring, wrapping on or off |
 * | `at` `{ x, y }` | the pen: where the next plain `string` goes |
 * | `text` `{ text, x, y }` | a text by its number (`words(n)`), or `{ of }`: by the number a value holds, or the value itself if it is a string |
 * | `string` `{ string }` | a plain string at the pen; or `{ of, x, y }`: a value as it is |
 * | `number` `{ of, x, y, digits, signed }` | a value right-aligned in `digits` places (made positive unless `signed`) |
 * | `stopIfFlag`, `skipIfFlag` `{ items }` | with the value `flag` set: stop here, or skip the next `items` items (default 1) |
 *
 * A value that is missing (or an empty string) leaves its item out. The `flag` may be a function, `(n) => boolean`,
 * asked at each stop or skip item with its ordinal in the block (a menu whose rows each follow a skip: one row left
 * out while it blinks).
 *
 * @example
const blocks = new TextBlocks({ blocks: layout.textBlocks, text: new IndexedText({ font, lineHeight: 10 }), words: (n) => texts[n] })
blocks.draw(frame, 'engineering', { param1: 'LIVING QUARTERS', param3: 1000 })
blocks.draw(frame, 'engineering', values, { colours: (c) => ({ 1: c + 16 }) })   // in a window's colours
 */
import type IndexedText from './IndexedText.ts'
import type { TextDrawOptions } from './IndexedText.ts'
import type IndexedSurface from './IndexedSurface.ts'

class TextBlocks {
  declare blocks: Record<string, TextBlock>
  declare text: IndexedText
  declare words: (n: number) => string
  declare colours: TextColours
  declare margin: number
  declare startColour: number

  /**
   * @param options
   * @param options.blocks By name: the blocks
   * @param options.text What draws them
   * @param options.words `(n) => string`: a text by its number
   * @param options.colours `(colour) => colours by the font's layer` (default `{ 1: colour }`)
   * @param options.margin Wrapped lines run this much short of the block's width (default 0)
   * @param options.startColour A block's colour until an item changes it (default 1)
   */
  constructor ({ blocks, text, words, colours = (c) => ({ 1: c }), margin = 0, startColour = 1 }: TextBlocksOptions) {
    this.blocks = blocks
    this.text = text
    this.words = words
    this.colours = colours
    this.margin = margin
    this.startColour = startColour
  }

  /** Whether there is a block of that name. */
  has (name: string): boolean {
    return !!this.blocks[name]
  }

  /**
   * A block drawn with its values; nothing for an unknown name.
   * @param surface
   * @param name
   * @param values By the names its items use; `flag` for the stop and skip items (a boolean, or `(n)` asked
   *   at each with its ordinal)
   * @param options
   * @param options.text Another font's text to draw it with (default the one given)
   * @param options.colours Other colours for this drawing, as the constructor's
   */
  draw (surface: IndexedSurface, name: string, values: TextValues = {}, options: TextBlockDrawOptions = {}): void {
    var block = this.blocks[name]
    if (!block) return
    var text = options.text || this.text
    var colours = options.colours || this.colours
    var colour = this.startColour
    var centre = false
    var wrap = false
    var pen = { x: block.x, y: block.y }
    var items = block.items
    var flags = 0
    var flag = (n: number): unknown => (typeof values.flag === 'function' ? values.flag(n) : values.flag)
    for (var i = 0; i < items.length; i++) {
      var it = items[i]
      switch (it.op) {
        case 'colour': colour = it.colour; break
        case 'centre': centre = it.on; break
        case 'wrap': wrap = it.on; break
        case 'at': pen = { x: it.x, y: it.y }; break
        case 'stopIfFlag': if (flag(flags++)) return; break
        case 'skipIfFlag': if (flag(flags++)) i += it.items || 1; break
        case 'text':
        case 'string': {
          var s = this.itemWords(it, values)
          if (s === null) continue
          var plain = it.string !== undefined
          var x = plain ? pen.x : it.x!
          var drawOptions: TextDrawOptions = { colours: colours(colour) }
          if (centre) {
            x = block.x + (block.centreShift || 0)
            drawOptions.centre = block.width
          }
          if (wrap) drawOptions.wrap = block.width - this.margin - (block.wrapIndent || 0)
          text.draw(surface, s, x, plain ? pen.y : it.y!, drawOptions)
          break
        }
        case 'number': {
          var v = values[it.of]
          if (v === undefined || v === null) continue
          text.number(surface, it.signed ? Number(v) : Math.abs(Number(v)), it.x, it.y, it.digits, { colours: colours(colour) })
          break
        }
      }
    }
  }

  /** A text or string item's words, or null when its value is missing. */
  itemWords (it: TextWordsItem, values: TextValues): string | null {
    if (it.op === 'text' && it.text !== undefined) return this.words(it.text)
    if (it.string !== undefined) return it.string
    var v = values[it.of!]
    if (v === undefined || v === null || v === '') return null
    return it.op === 'text' && typeof v === 'number' ? this.words(v) : String(v)
  }
}

/** The colours by the font's layer for a block's colour. */
export type TextColours = (colour: number) => Record<number, number>

/** The options of {@link TextBlocks}. */
export interface TextBlocksOptions {
  blocks: Record<string, TextBlock>
  text: IndexedText
  words: (n: number) => string
  colours?: TextColours
  margin?: number
  startColour?: number
}

/** The options of {@link TextBlocks#draw}. */
export interface TextBlockDrawOptions {
  text?: IndexedText
  colours?: TextColours
}

/** A block's values by the names its items use, and the `flag` its stop and skip items ask. */
export interface TextValues {
  flag?: boolean | ((n: number) => unknown)
  [name: string]: unknown
}

/** A block of laid-out text. */
export interface TextBlock {
  x: number
  y: number
  width: number
  items: TextItem[]
  centreShift?: number
  wrapIndent?: number
}

/** A `text` or `string` item: a text by its number, a plain string, or a value (`of`). */
export interface TextWordsItem {
  op: 'text' | 'string'
  text?: number
  string?: string
  of?: string
  x?: number
  y?: number
}

/** A `number` item: a value right-aligned in `digits` places. */
export interface TextNumberItem {
  op: 'number'
  of: string
  x: number
  y: number
  digits: number
  signed?: boolean
}

/** An item of a {@link TextBlock}, by its `op`. */
export type TextItem =
  | { op: 'colour', colour: number }
  | { op: 'centre' | 'wrap', on: boolean }
  | { op: 'at', x: number, y: number }
  | { op: 'stopIfFlag' | 'skipIfFlag', items?: number }
  | TextWordsItem
  | TextNumberItem

export default TextBlocks
