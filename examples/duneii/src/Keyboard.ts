// The keys in a battle, unless a screen is over the play screen: the arrow keys scroll the map (not the original's
// strips at the map's edges, left out on purpose) and, with a unit selected, a letter presses its order button
// whose name starts with it (Attack, Move, Retreat, Guard), or R the structure's Repair button.

import type { IndexedTileMap, Input } from '../../../index.ts'
import type { PanelButtons } from './PanelButtons.ts'

/** The options of a {@link Keyboard}. */
export interface KeyboardOptions {
  map: IndexedTileMap
  buttons: PanelButtons
}

export class Keyboard {
  declare map: IndexedTileMap
  declare buttons: PanelButtons

  /**
   * @param options
   * @param options.map The view, scrolled
   * @param options.buttons The buttons the letters press
   */
  constructor ({ map, buttons }: KeyboardOptions) {
    this.map = map
    this.buttons = buttons
  }

  // Steps (GUI ticks) between scrolls while an arrow key is held
  static get SCROLL_EVERY () { return 5 }
  static get LETTERS () { return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' }

  /** One step: the engine's input, sampled for it, and the step's count. */
  update (input: Input, ticks: number): void {
    const dx = input.axis('left', 'right')
    const dy = input.axis('up', 'down')
    if ((dx || dy) && ticks % Keyboard.SCROLL_EVERY === 0) this.map.scrollBy(dx, dy)
    // The letters are not bound to actions: Tenkai's Input answers for a key by its code
    for (const letter of Keyboard.LETTERS) {
      if (input.pressed('Key' + letter)) this.buttons.shortcut(letter)
    }
  }
}
