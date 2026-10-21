// V on the asteroid views: the version's lines over the view, everything held until a mouse button.

import { HeldScreen } from './HeldScreen.js'

export class VersionScreen extends HeldScreen {
  opening () {
    this.gui.view.version = this.gui.layout.codeScreens.version
  }

  closing () {
    this.gui.view.version = null
  }
}
