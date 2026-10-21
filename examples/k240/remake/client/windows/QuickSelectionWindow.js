// QUICK SELECTION: the function keys F1-F10 and the asteroid each jumps to (the page keeps them: the view's `quick`),
// a name green for the player's colony, red for the aliens', orange for an asteroid nobody holds, or --- NONE ---. A
// click on a key's row closes it and the next asteroid clicked on the belt map is stored in that key; then it opens
// again showing it. The keys themselves are the asteroid view's (PlayInput).

import { GameWindow } from '../GameWindow.js'

// What a key with no asteroid shows (the program's own string, not among the texts)
const NONE = '--- NONE ---'

export class QuickSelectionWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'quickSelection' })
  }

  get keys () {
    return this.gui.view.quick
  }

  openWith () {
    this.show()
  }

  /** A click on a key's row: that key picks the next asteroid clicked on the belt map. */
  press (x, y) {
    const row = Math.floor((y - 70) / 10)
    if (y < 70 || row > 9) return
    const picker = this.gui.picker
    const onMap = !!(picker && picker.opened)
    this.close()
    this.gui.pick(null, (slot) => {
      this.keys[row] = slot
      if (onMap) picker.show()
      this.show()
    })
  }

  /** A stored asteroid's name colour: by who holds it. */
  static colour (a) {
    switch (a.owner) {
      case 'player': return 11
      case 'alien': return 9
      default: return 6
    }
  }

  content (s) {
    this.gui.blocks.draw(s, 'quickSelection')
    const known = this.state.asteroids || []
    this.keys.forEach((slot, i) => {
      const a = slot === null || slot === undefined ? null : known.find((x) => x.slot === slot)
      const y = 70 + i * 10
      if (a) this.write(a.name, 96, y, { colour: QuickSelectionWindow.colour(a) })
      else this.write(NONE, 96, y, { colour: 12 })
    })
  }
}
