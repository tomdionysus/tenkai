// A player's seat in the station: the officer they play (his number, or null while they are on the commander
// screen), their command this tick (Stick), and their screens: the full screen open (ScreenMode), the map and
// information screens (MapScreenState) and the droid's report there (Speech). The station keeps one for each player
// in it, in player order; with one player this is the original's game.

import { Stick } from './Stick.js'

export class PlayerSeat {
  /**
   * @param {object} parts
   * @param {number} parts.number The player's number (from 1)
   * @param {ScreenMode} parts.screen
   * @param {MapScreenState} parts.map
   * @param {Speech} parts.speech
   */
  constructor ({ number, screen, map, speech }) {
    this.number = number
    this.officer = null
    this.command = Stick.none()
    this.screen = screen
    this.map = map
    this.speech = speech
    // The player's window ({ width, height, focusX, focusY } in game pixels, src/Layout.js), for streaming
    // (src/StreamArea.js); null until their page says
    this.window = null
    // The droid models its officer may commission, as the server says (index 1-8)
    this.models = []
    // The open terminal's zone and STATUS line, as the server says ({ openZone, status }), or null
    this.terminal = null
  }

  snapshot () {
    return { number: this.number, officer: this.officer, command: Object.assign({}, this.command), screen: this.screen.snapshot(), map: this.map.snapshot(), speech: this.speech.snapshot(), window: this.window }
  }

  /** Puts the seat back as a snapshot says; `droid(id)` finds a droid (the report's subject). */
  restore (s, droid) {
    this.officer = s.officer
    this.command = Object.assign({}, s.command)
    this.screen.restore(s.screen)
    this.map.restore(s.map)
    this.speech.restore(s.speech, droid)
    this.window = s.window || null
    this.models = s.models ? s.models.slice() : []
    this.terminal = s.terminal || null
  }
}
