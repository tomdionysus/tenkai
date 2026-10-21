// The end of the mission: an outro picture with INCOMING, ENCODED MESSAGE FROM TETRACORP... and, after 100 frames,
// the message: the race beaten (the Swixarans' own words), or every asteroid lost. A press goes back to the setup.

import { FullScreen } from '../FullScreen.js'

export class OutroScreen extends FullScreen {
  constructor ({ gui }) {
    super({ gui, picture: 'outro1', holds: false, shown: () => !!gui.session.state && ['won', 'lost'].includes(gui.session.state.phase) })
    this.lost = gui.assets.screens.outro2
    this.won = gui.assets.screens.outro1
  }

  paint () {
    const lost = this.state && this.state.phase === 'lost'
    this.art = lost ? this.lost : this.won
    this.picture.palette = this.art.palette
    super.paint()
  }

  content (s) {
    const state = this.state
    const opts = { font: 'window', colour: 14, window: true }
    this.gui.text.draw(s, this.text(318), 16, 16, opts)
    if (this.frames < 100) return
    const text = state.phase === 'lost' ? 250 : state.race === 6 ? 251 : 310
    this.gui.text.draw(s, this.text(text), 16, 56, Object.assign({ wrap: 288 }, opts))
  }

  press () {
    if (this.frames < 100) return
    this.gui.session.act({ type: 'quit' })
  }
}
