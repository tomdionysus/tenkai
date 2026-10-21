// V on the asteroid views: the version's lines over the view, everything held until a mouse button.

import { Screen } from '../../../../../index.js'

export class VersionScreen extends Screen {
  constructor ({ gui }) {
    super({ modal: true, width: 320, height: 200, shown: () => this.opened })
    this.gui = gui
    this.opened = false
  }

  open () {
    if (!this.opened) this.gui.hold()
    this.opened = true
    this.gui.view.version = this.gui.layout.codeScreens.version
    this.gui.engine.showScreen(this)
  }

  close () {
    if (this.opened) this.gui.release()
    this.opened = false
    this.gui.view.version = null
  }

  click () {
    this.close()
    return true
  }
}
