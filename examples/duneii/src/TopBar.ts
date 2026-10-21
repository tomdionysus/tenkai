// The bar across the top: the house's credits counter in the boxes at its right end and the message line under the
// buttons, both running on the original's GUI ticks (50 a second, as its vertical blank: the engine's steps): the
// counter rolling toward the credits (CreditsCounter), the line a Tenkai MessageLine as the original runs it
// (OpenDUNE's GUI_DisplayText, the same Westwood code: a line held 900 ticks unless something more important waits,
// a change scrolling over 10, the original copying a 24-line buffer holding the new line at 2 and the old at 13).

import { IndexedSurface, MessageLine } from '../../../index.ts'
import type { IndexedFont, IndexedSheet } from '../../../index.ts'
import type { DuneState } from '../common/types.ts'
import { CreditsCounter } from './CreditsCounter.ts'
import type { Layout } from './Layout.ts'

/** The options of a {@link TopBar}. */
export interface TopBarOptions {
  layout: Layout
  sprites: IndexedSheet
  messageFont: IndexedFont
}

export class TopBar {
  declare sprites: IndexedSheet
  declare messageFont: IndexedFont
  declare layout: Layout
  declare counter: CreditsCounter
  declare line: MessageLine
  /** The credits the counter runs toward, or null before any are known */
  declare credits: number | null

  /**
   * @param options
   * @param options.sprites The credits boxes and digits
   * @param options.messageFont
   * @param options.layout
   */
  constructor ({ layout, sprites, messageFont }: TopBarOptions) {
    this.sprites = sprites
    this.messageFont = messageFont
    this.layout = layout
    this.counter = new CreditsCounter()
    this.line = new MessageLine({ hold: 900, scroll: 10, gap: TopBar.LINE_GAP })
    this.credits = null
  }

  static get LINE_X () { return 9 }
  static get LINE_TOP () { return 21 }
  static get LINE_ROWS () { return 11 }
  // Where the line rests in the strip, and how far below the new line the old one goes
  static get LINE_REST () { return 2 }
  static get LINE_GAP () { return 11 }

  say (text: string, importance = 0): void {
    this.line.say(text, importance)
  }

  /** One GUI tick: the counter rolls toward the credits, the line scrolls. */
  tick (credits?: number | null): void {
    if (credits !== undefined && credits !== null) this.credits = credits
    if (this.credits !== null) this.counter.tick(this.credits)
    this.line.step()
  }

  draw (frame: IndexedSurface, state: DuneState | null, house: number | null): void {
    this.counter.draw(frame, this.sprites, this.layout.width - 320)
    this.drawLine(frame, this.messageFont)
  }

  /** The message line's rows, clipped to the strip's rows. */
  drawLine (frame: IndexedSurface, font: IndexedFont): void {
    const top = TopBar.LINE_TOP
    const clip = { x: 0, y: top, width: frame.width, height: TopBar.LINE_ROWS }
    for (const { text, y } of this.line.rows()) {
      const scratch = new IndexedSurface({ width: frame.width, height: font.height + 2, transparent: true })
      font.draw(scratch, text, TopBar.LINE_X, 0, { colours: { 1: 0 } })
      frame.blit(scratch, { dx: 0, dy: top + TopBar.LINE_REST + y, clip })
    }
  }
}
