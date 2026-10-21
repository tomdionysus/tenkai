// Each screen's typewriter, made from what it types (data/typing.json): its texts by name, the ship's name or
// the deck's title where it types those, and what is done when it ends.

import { Typewriter } from './Typewriter.ts'
import type { ProgramStep } from './Typewriter.ts'
import type { Entrances } from './Typist.ts'
import type { Things } from './Things.ts'
import type { Thing } from './Thing.ts'
import type { Player } from '../../common/Player.ts'
import type { GameTables } from '../../common/GameTables.ts'
import type { TypingData } from '../../common/types.ts'
import type { Printing } from './types.ts'

/** What a screen that types for itself needs: the printing, the entrances, its text's name, its letters' shadows. */
export interface TypingParts {
  text: Printing
  entrances: Entrances
  words: string
  shadowed: boolean
}

/** How a screen's typewriter is made: what its steps call when done, where it starts, what it follows. */
export interface TypeOptions {
  done?: Record<string, () => void>
  x?: number
  y?: number
  after?: Thing | null
  things?: Things | null
  sound?: (number: number, channel: number) => void
}

const SHIP_NAME = 3 // the ship's text that is its name

export class Typing {
  declare typing: TypingData
  declare text: Printing
  declare things: Things | null
  declare entrances: Entrances
  declare shadowed: Set<string>
  declare player: Player | null

  /**
   * @param options
   * @param options.typing data/typing.json
   * @param options.text the printing: { cursor, reader, store (the Texts) }
   * @param options.things
   * @param options.tables the animation lists
   * @param options.player whose deck's title it types
   */
  constructor ({ typing, text, things, tables, player }: { typing: TypingData, text: Printing, things: Things | null, tables: GameTables, player: Player | null }) {
    this.typing = typing
    this.text = text
    this.things = things
    this.entrances = { animations: tables.animations, names: typing.entrances }
    this.shadowed = new Set(typing.shadowed || [])
    this.player = player
  }

  /** What a screen that types for itself needs: the printing, the entrances, the words (its text's name). */
  parts (screen: string): TypingParts {
    return { text: this.text, entrances: this.entrances, words: this.typing.screens[screen][0].text as string, shadowed: this.shadowed.has(screen) }
  }

  /**
   * A screen's typewriter, taking turns from the next pass (or straight after a thing, `after`, from this pass): what
   * it calls when done given by name.
   */
  type (screen: string, { done = {}, x = 0, y = 0, after = null, things = this.things, sound = () => {} }: TypeOptions = {}): Typewriter {
    const program = this.typing.screens[screen].map((step): ProgramStep => {
      switch (step.text) {
        case 'shipName': return { text: this.text.store.shipText(SHIP_NAME) }
        // A deck's title is typed for a player's screen (the decks' own typing types none)
        case 'deckName': return { text: this.text.store.deckText(this.player!.deck, 'title') }
        // A step with nothing to call is typed as it is
        default: return step.done ? { done: done[step.done] } : step as ProgramStep
      }
    })
    const typing = this.typing
    // The things it types among: the player's screen's, or those given (a deck's)
    const among = things as Things
    const typewriter = new Typewriter({ program, text: this.text, things: among, entrances: this.entrances, sound, x, y, shadowed: this.shadowed.has(screen), clears: (typing.clears || []).includes(screen), hook: (typing.hooks || {})[screen] || 0 })
    return after ? among.addAfter(after, typewriter) : among.add(typewriter)
  }
}
