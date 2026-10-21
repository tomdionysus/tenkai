// A plain screen over the asteroid view that holds the belt's time while it is open: modal, the view's size, shown
// while opened; a subclass sets what the view shows meanwhile (`opening`, `closing`) and what closes it.

import { Screen } from '../../../../index.ts'
import type { Gui } from '../Gui.ts'
import type { WithGui } from '../types.ts'

export class HeldScreen extends Screen {
  declare gui: Gui
  declare opened: boolean

  constructor ({ gui }: WithGui) {
    super({ modal: true, width: 320, height: 200, shown: () => this.opened })
    this.gui = gui
    this.opened = false
  }

  open (): void {
    if (!this.opened) this.gui.hold()
    this.opened = true
    this.opening()
    this.gui.engine.showScreen(this)
  }

  close (): void {
    if (this.opened) this.gui.release()
    this.opened = false
    this.closing()
  }

  opening (): void {}

  closing (): void {}

  click (): boolean {
    this.close()
    return true
  }
}
