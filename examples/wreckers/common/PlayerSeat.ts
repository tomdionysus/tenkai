// A player's seat in the station: the officer they play (his number, or null while they are on the commander
// screen), their command this tick (Stick), and their screens: the full screen open (ScreenMode), the map and
// information screens (MapScreenState) and the droid's report there (Speech). The station keeps one for each player
// in it, in player order; with one player this is the original's game.

import { Stick } from './Stick.ts'
import type { ScreenMode } from './ScreenMode.ts'
import type { MapScreenState } from './MapScreenState.ts'
import type { Speech } from './Speech.ts'
import type { TerminalLine } from './TerminalStatus.ts'
import type { StationCommand, StickInput, ViewWindow } from './types.ts'

/** The parts of a {@link PlayerSeat}. */
export interface PlayerSeatParts {
  number: number
  screen: ScreenMode
  map: MapScreenState
  speech: Speech
}

/** An open terminal as the server says: the zone it was opened in and its STATUS line. */
export interface SeatTerminal {
  openZone: number
  status: TerminalLine
}

/** A seat as plain data. */
export interface PlayerSeatSnapshot {
  number: number
  officer: number | null
  command: StickInput | StationCommand
  screen: ReturnType<ScreenMode['snapshot']>
  map: ReturnType<MapScreenState['snapshot']>
  speech: ReturnType<Speech['snapshot']>
  window: ViewWindow | null
}

/** A seat as the station's snapshot carries it: with the models its officer may commission and its terminal. */
export interface PlayerSeatView extends PlayerSeatSnapshot {
  models?: boolean[]
  terminal?: SeatTerminal | null
}

export class PlayerSeat {
  declare number: number
  declare officer: number | null
  declare command: StickInput | StationCommand
  declare screen: ScreenMode
  declare map: MapScreenState
  declare speech: Speech
  declare window: ViewWindow | null
  declare models: boolean[]
  declare terminal: SeatTerminal | null
  /** The zone the seat's terminal was opened in (set as it opens). */
  declare terminalZone?: number

  /**
   * @param parts
   * @param parts.number The player's number (from 1)
   * @param parts.screen
   * @param parts.map
   * @param parts.speech
   */
  constructor ({ number, screen, map, speech }: PlayerSeatParts) {
    this.number = number
    this.officer = null
    this.command = Stick.none()
    this.screen = screen
    this.map = map
    this.speech = speech
    // The player's window ({ width, height, focusX, focusY } in game pixels, src/Layout.ts), for streaming
    // (common/StreamArea.ts); null until their page says
    this.window = null
    // The droid models its officer may commission, as the server says (index 1-8)
    this.models = []
    // The open terminal's zone and STATUS line, as the server says ({ openZone, status }), or null
    this.terminal = null
  }

  snapshot (): PlayerSeatSnapshot {
    return { number: this.number, officer: this.officer, command: Object.assign({}, this.command), screen: this.screen.snapshot(), map: this.map.snapshot(), speech: this.speech.snapshot(), window: this.window }
  }

  /** Puts the seat back as a snapshot says; `droid(id)` finds a droid (the report's subject). */
  restore (s: PlayerSeatView, droid: Parameters<Speech['restore']>[1]): void {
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
