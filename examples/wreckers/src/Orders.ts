// What the player asks of the server, by name, over the game client's `act` (common/Station.ts act decides what
// each does): the one place that knows the actions' shapes. The client is looked up each time, as it is made before
// the server is found.

import type { ScreenModeFields, SeatKey, StationAction } from '../common/types.ts'

/** The client the orders go through: anything with the game client's `act`. */
export interface OrdersClient {
  act (action: StationAction): void
}

export class Orders {
  declare client: () => OrdersClient | null

  /**
   * @param client `client()`: the Tenkai GameClient, or null before the server is found
   */
  constructor (client: () => OrdersClient | null) {
    this.client = client
  }

  /** Any action, as the station's `act` takes it (the frame scripts' hook). */
  act (action: StationAction): void {
    const c = this.client()
    if (c) c.act(action)
  }

  /** A key of the original's key table (common/SeatKeys.ts), with a slot number for 'slot'. */
  key (name: SeatKey, n?: number): void {
    this.act(n === undefined ? { key: name } : { key: name, n })
  }

  /** Wake officer k (the commander screen's choice). */
  wake (k: number): void {
    this.act({ wake: k })
  }

  /** The officer leaves play for the commander screen. */
  leave (): void {
    this.act({ leave: true })
  }

  /** The fire key must come up before it fires again. */
  waitRelease (w = true): void {
    this.act({ waitRelease: w })
  }

  /** The window's size and the officer's place in it, for the server to stream every character in it. */
  window (width: number, height: number, focusX: number, focusY: number): void {
    this.act({ window: { width, height, focusX, focusY } })
  }

  /** A bulb console's slider ('x' or 'y') set from a pointer height. */
  slider (which: 'x' | 'y', y: number): void {
    this.act({ slider: which, y })
  }

  /** A droid commissioned at the factory desk: port n, model type. */
  commission (port: number, type: number): void {
    this.act({ commission: { port, type } })
  }

  /** The player's screen mode set: `{ menu }` or `{ scanner }`. */
  mode (mode: Partial<ScreenModeFields>): void {
    this.act({ mode })
  }

  /** The promotion letter read. */
  letterDone (): void {
    this.act({ letterDone: true })
  }

  /** The game is over for this page (the end sequence shows). */
  over (): void {
    this.act({ over: true })
  }

  /** NEW: a new game. */
  newGame (): void {
    this.act({ newGame: true })
  }

  /** A test set-up by name (?test=battlepod). */
  test (name: string): void {
    this.act({ test: name })
  }
}
