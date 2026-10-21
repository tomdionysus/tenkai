// The console's droid library: one class at a time from the droid's own form on (left and right step through the
// classes, round), its picture and number shown; up or down types out its description a line at a time (words from
// a word list, with full stops and commas), each line typed under the last; a full page waits for the stick again.
// Fire leaves.

import type { RobotClass } from '../../common/RobotClass.ts'
import type { RobotClasses } from '../../common/RobotClasses.ts'
import type { GameTables } from '../../common/GameTables.ts'
import type { WordList } from '../../common/WordList.ts'
import type { DatabasePicture } from '../../common/DatabasePicture.ts'
import type { Glyph } from '../../common/Font.ts'
import type { ScreenParts } from './Voyager.ts'
import type { Turns } from './types.ts'

/** Where the library stands: a class being shown, the stick let go, a class chosen, a description typed. */
type DatabaseState = 'showing' | 'lettingGo' | 'pageLettingGo' | 'endedLettingGo' | 'choosing' | 'typing' | 'pageFull' | 'ended'

/** The options of a {@link RobotDatabase}. */
export interface RobotDatabaseOptions extends ScreenParts {
  classes: RobotClasses
}

const CLASS_SIZE = 0x2e
const LINE_END = 0xaf // a line this low starts a new page
const RIGHT_EDGE = 0x136
const LEFT = 0x60
const TEXT_TOP = 0x10

// The description's codes below the word numbers: its end, a line's end, a full stop, a comma
const TEXT_END = 0
const NEW_LINE = 1
const FULL_STOP = 2
const COMMA = 3
const FULL_STOP_CHAR = 0x2e
const COMMA_CHAR = 0x2c
const SPACE_CHAR = 0x20
const MARK_WIDTH = 4
const SPACE_WIDTH = 8
const LOWER_A = 0x61
const LOWER_Z = 0x7a
const CASE_BIT = 0x20
// The class's picture: a frame of boxes stamped, then the class's two frames drawn with their shadows
const BOX = 0x81
const SHADOWED = 0x40
const SCREEN_WIDTH = 320
const SCREEN_HEIGHT = 200
const STEP_SOUND = 0x32 // to another class; a page started or turned
const PAGE_SOUND = 0x33

export class RobotDatabase {
  declare flow: ScreenParts['flow']
  declare stick: ScreenParts['stick']
  declare things: ScreenParts['things']
  declare typing: ScreenParts['typing']
  declare player: ScreenParts['player']
  declare classes: RobotClasses
  declare tables: GameTables
  declare texts: ScreenParts['texts']
  declare words: WordList
  declare layout: DatabasePicture
  declare capital: boolean
  declare lineWanted: boolean
  declare state: DatabaseState
  declare shown: number
  declare last: number
  declare description: string
  declare at: number

  /**
   * @param options
   * @param options.flow
   * @param options.stick
   * @param options.things
   * @param options.typing
   * @param options.player
   * @param options.classes
   * @param options.tables the word list, the database's layout and pictures
   * @param options.texts the texts printed and written into: { store (the Texts), numbers, cursor }
   */
  constructor ({ flow, stick, things, typing, player, classes, tables, texts }: RobotDatabaseOptions) {
    this.flow = flow
    this.stick = stick
    this.things = things
    this.typing = typing
    this.player = player
    this.classes = classes
    this.tables = tables
    this.texts = texts
    this.words = tables.words
    this.layout = tables.database
    this.capital = false
    this.lineWanted = false
    this.state = 'showing'
  }

  * show (): Turns {
    const form = this.player.form
    this.shown = form
    this.last = form
    this.state = 'showing'
    do {
      yield * this.step()
      yield * this.flow.cycle()
    } while (!this.stick.pressed)
    this.things.clear()
  }

  * step (): Turns {
    const x = this.stick.x
    const y = this.stick.y
    const cursor = this.texts.cursor
    switch (this.state) {
      case 'showing':
        this.things.clear()
        yield * this.showClass()
        cursor.margin = LEFT
        this.state = 'lettingGo'
        break
      case 'lettingGo':
        if (!y) this.state = 'choosing'
        break
      case 'pageLettingGo':
        if (!y) this.state = 'pageFull'
        break
      case 'endedLettingGo':
        if (!y) this.state = 'ended'
        break
      case 'choosing': this.choose(x, y); break
      case 'typing': this.typeLine(); break
      case 'pageFull':
        if (!y) break
        this.flow.voyage.sounds.sound(PAGE_SOUND, 1)
        this.state = 'typing'
        this.things.clear()
        yield * this.showClass()
        this.lineWanted = true
        cursor.y = TEXT_TOP
        break
      case 'ended':
        if (!(x | y)) break
        this.flow.voyage.sounds.sound(PAGE_SOUND, 1)
        this.state = 'showing'
        break
      default:
    }
  }

  // Left and right step through the classes (round from the last to the first); up or down starts the description
  choose (x: number, y: number): void {
    if (x) {
      const to = ((x * CLASS_SIZE + this.shown) << 16) >> 16
      if (to < 0) this.shown = this.last
      else if (to > ((this.last << 16) >> 16)) this.shown = 0
      else this.shown = to
      this.flow.voyage.sounds.sound(STEP_SOUND, 0)
      this.state = 'showing'
      return
    }
    if (!y) return
    this.flow.voyage.sounds.sound(PAGE_SOUND, 1)
    // The class's description, read from its start
    this.description = this.texts.store.description(Math.floor(this.shown / CLASS_SIZE))
    this.at = 0
    this.state = 'typing'
    this.lineWanted = true
    this.capital = true
    this.texts.cursor.y = TEXT_TOP
  }

  // The class shown: its number in the title's text, then a cycle
  * showClass (): Turns {
    if (this.tables.table('robotPictures').entry(0)) throw new Error('the database pictures are not remade (the cracked build has none)')
    this.flow.voyage.screen('database')
    const cls = this.classes.of(this.shown)
    this.picture(cls)
    this.texts.numbers.write(cls.number, 1, 'textRobotNumber')
    this.flow.print('textRobotTitle')
    yield * this.flow.cycle()
  }

  // The class's picture: the frame of boxes, then its two frames with their shadows where the layout says
  picture (cls: RobotClass): void {
    const display = this.flow.voyage.display
    for (const box of this.layout.boxes) display.stamp(BOX + box.step, box.x, box.y)
    const names = ['frameBase', 'frameOther'] as const
    for (let k = 0; k < names.length; k++) {
      const frame = cls[names[k]]
      const at = this.layout.frames[k]
      if (frame) display.picture([SHADOWED, frame, at.x, at.y, at.depth, 0, 0, SCREEN_HEIGHT, 0, SCREEN_WIDTH, 0, frame, 0])
    }
  }

  // A line of the description, when the last line asked for it: words until the line is full or the text says it ends
  typeLine (): void {
    if (!this.lineWanted) return
    this.lineWanted = false
    const cursor = this.texts.cursor
    const store = this.texts.store
    const font = cursor.fontRecord()
    const y = (font.height + cursor.leading + cursor.y) & 0xffff
    if (((y << 16) >> 16) >= LINE_END) {
      this.state = 'pageLettingGo'
      return
    }
    cursor.y = y
    const description = this.description
    let text = this.at
    const line = 'databaseLine'
    const spacing = () => cursor.spacing
    let x = cursor.margin
    let n = 0
    for (;;) {
      const code = store.code(description, text)
      if (code === TEXT_END) {
        this.state = 'endedLettingGo'
        break
      }
      if (code === NEW_LINE) {
        text++
        break
      }
      if (code === FULL_STOP || code === COMMA) {
        if (code === FULL_STOP) this.capital = true
        store.setCode(line, n, code === FULL_STOP ? FULL_STOP_CHAR : COMMA_CHAR)
        text++
        n++
        x += MARK_WIDTH + spacing()
        store.setCode(line, n, SPACE_CHAR)
        n++
        x += SPACE_WIDTH + spacing()
        continue
      }
      const word = this.words.word(code)
      let k = n
      const capital = this.capital
      let full = false
      for (let at = 0; at < word.length; at++) {
        let c = word[at]
        if (this.capital) {
          this.capital = false
          const s = (c << 24) >> 24
          if (s >= LOWER_A && s <= LOWER_Z) c ^= CASE_BIT
        }
        store.setCode(line, k, c)
        k++
        // The word list's letters are all the font's
        x = (x + (font.glyph(c) as Glyph).width) & 0xffff
        if (((x << 16) >> 16) >= RIGHT_EDGE) {
          this.capital = capital
          full = true
          break
        }
        x = (x + spacing()) & 0xffff
      }
      if (full) break
      n = k
      text++
      const next = store.code(description, text)
      if (next === FULL_STOP || next === COMMA) continue
      store.setCode(line, n, SPACE_CHAR)
      n++
      x += SPACE_WIDTH + spacing()
    }
    store.setCode(line, n, 0)
    this.at = text
    this.typing.type('databaseLine', { x: cursor.margin, y: cursor.y, done: { lineTyped: () => { this.lineWanted = true } } })
  }
}
