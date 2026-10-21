// The start of a mission on Tetracorp's picture: LAST MINUTE INTELLIGENCE with the race's hint, the equipment
// Tetracorp gives (the blueprints owned at the start), and PRESS A MOUSE BUTTON TO CONTINUE; a click starts the clock.

import type { IndexedSurface } from '../../../index.ts'
import { FullScreen } from './FullScreen.ts'
import type { WithGui } from './types.ts'

export class BriefingScreen extends FullScreen {
  constructor ({ gui }: WithGui) {
    super({ gui, picture: 'tetracorp', shown: () => !!gui.session.state && gui.session.state.phase === 'briefing' })
  }

  content (s: IndexedSurface): void {
    const state = this.state
    if (!state) return
    const opts = { font: 'game', colour: 14, window: true }
    const race = this.gui.assets.races[state.scenario || 1]
    this.gui.text.draw(s, this.text(547), 16, 16, opts)
    this.gui.text.draw(s, this.text(540 + race.scenario.scenario), 16, 42, Object.assign({ wrap: 288 }, opts))
    let y = this.gui.text.draw(s, this.text(223), 16, 92, opts)
    for (const b of (state.briefing ? state.briefing.equipment : [])) y = this.gui.text.draw(s, b, 32, y, opts)
    this.gui.text.draw(s, this.text(599), 16, 180, opts)
  }

  press (): void {
    this.gui.session.act({ type: 'play' })
  }
}
