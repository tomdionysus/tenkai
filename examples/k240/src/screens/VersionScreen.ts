// V on the asteroid views: the version's lines over the view, everything held until a mouse button.

import { HeldScreen } from './HeldScreen.ts'

export class VersionScreen extends HeldScreen {
  opening (): void {
    this.gui.view.version = this.gui.layout.codeScreens.version
  }

  closing (): void {
    this.gui.view.version = null
  }
}
