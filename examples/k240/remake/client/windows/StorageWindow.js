// STORAGE: the ore in store on the watched asteroid, each of the ten kinds, and TOTAL : stored / capacity (300 for each
// storage facility, 600 for each tower). Opened by a click on a storage facility, tower or protected tower (the title
// is the facility's, as the original's descriptor has it for all three).

import { GameWindow } from '../GameWindow.js'

export class StorageWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'storage' })
  }

  openWith () {
    if (!this.state.watching) return
    this.show()
  }

  content (s) {
    const a = this.state.watching
    if (!a) return
    const c = a.colony
    const stores = c ? c.stores : new Array(10).fill(0)
    this.gui.blocks.draw(s, 'storage', Object.assign({
      param1: a.name,
      param2: stores.reduce((x, n) => x + n, 0),
      param3: c ? c.storage : 0
    }, Object.fromEntries(stores.map((n, i) => ['rows[' + i + ']', n]))))
  }
}
