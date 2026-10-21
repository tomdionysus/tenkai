// GAME PAUSED.: the view stays, the words on the bottom line, everything held until a key or a button.

import { HeldScreen } from './HeldScreen.ts'

export class PauseScreen extends HeldScreen {
  /** Any key closes it: the engine's key event and the page's key code alike. */
  key (key: KeyboardEvent | string): boolean {
    this.close()
    return false
  }

  opening (): void {
    this.gui.view.paused = true
  }

  closing (): void {
    this.gui.view.paused = false
  }
}
