// GAME PAUSED.: the view stays, the words on the bottom line, everything held until a key or a button.

import { Screen } from '../../../../../index.js'

export class PauseScreen extends Screen {
  constructor ({ gui }) {
    super({ modal: true, width: 320, height: 200, shown: () => this.opened })
    this.gui = gui
    this.opened = false
  }

  open () {
    if (!this.opened) this.gui.hold()
    this.opened = true
    this.gui.view.paused = true
    this.gui.engine.showScreen(this)
  }

  close () {
    if (this.opened) this.gui.release()
    this.opened = false
    this.gui.view.paused = false
  }

  click () {
    this.close()
    return true
  }

  key () {
    this.close()
  }
}
