// A window's buttons (the Options window's rows, its saved games, Game controls' settings, Yes and No): Tenkai
// Buttons on the window's own Hotspots, acting at the press as the original's windows do, each drawn as a raised
// box with its words (DUNE.ENG's by number, or words given), from 4 in and 3 down or centred. A window shows a set
// of them at a time (the Options window's rows, then its question's Yes and No).

import { Buttons } from '../../../index.ts'
import type { Button, Hotspots, IndexedSurface } from '../../../index.ts'
import type { WindowArt } from './WindowArt.ts'

/** A window's button: its words (a DUNE.ENG number or words), whether they are centred, and what a press does. */
export interface WindowButton extends Button {
  text: string | number
  centred?: boolean
}

/** The options of a {@link WindowButtons}. */
export interface WindowButtonsOptions {
  hotspots: Hotspots
  art: WindowArt
  strings: string[]
}

export class WindowButtons<B extends WindowButton = WindowButton> {
  declare art: WindowArt
  declare strings: string[]
  declare set: Buttons<B, IndexedSurface>

  /**
   * @param options
   * @param options.hotspots The window's (a ModalScreen's)
   * @param options.art
   * @param options.strings DUNE.ENG
   */
  constructor ({ hotspots, art, strings }: WindowButtonsOptions) {
    this.art = art
    this.strings = strings
    this.set = new Buttons<B, IndexedSurface>({ hotspots, paint: (frame, b) => this.paint(frame, b) })
  }

  static get INSET_X () { return 4 }
  static get INSET_Y () { return 3 }

  /** The buttons shown now. */
  get buttons (): B[] {
    return this.set.buttons
  }

  /**
   * The buttons shown now, in place of any before: each `{ text, x, y, width, height, centred, act }` (`text` a
   * DUNE.ENG number or words; `act` what a press does, or null for a button that does nothing yet).
   */
  show (buttons: B[]): void {
    this.set.show(buttons)
  }

  /** A button's words. */
  words (b: WindowButton): string {
    return typeof b.text === 'number' ? this.strings[b.text] || '' : b.text
  }

  /** One button: raised, its words from 4 in and 3 down, or centred. */
  paint (frame: IndexedSurface, b: WindowButton): void {
    this.art.raised(frame, b.x, b.y, b.width, b.height)
    if (b.centred) this.art.centre(frame, this.words(b), b.x + (b.width >> 1), b.y + WindowButtons.INSET_Y)
    else this.art.write(frame, this.words(b), b.x + WindowButtons.INSET_X, b.y + WindowButtons.INSET_Y)
  }

  draw (frame: IndexedSurface): void {
    this.set.draw(frame)
  }
}
