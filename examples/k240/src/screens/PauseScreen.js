// GAME PAUSED.: the view stays, the words on the bottom line, everything held until a key or a button.

import { HeldScreen } from './HeldScreen.js'

export class PauseScreen extends HeldScreen {
  opening () {
    this.gui.view.paused = true
  }

  closing () {
    this.gui.view.paused = false
  }

  key () {
    this.close()
  }
}
