// What the player asks of the server, by name, over the game client's `act` (src/Station.js act decides what each
// does): the one place that knows the actions' shapes. The client is looked up each time, as it is made before
// the server is found.

export class Orders {
  /**
   * @param {function} client `client()`: the Tenkai GameClient, or null before the server is found
   */
  constructor (client) {
    this.client = client
  }

  /** Any action, as the station's `act` takes it (the frame scripts' hook). */
  act (action) {
    const c = this.client()
    if (c) c.act(action)
  }

  /** A key of the original's key table (src/SeatKeys.js), with a slot number for 'slot'. */
  key (name, n) {
    this.act(n === undefined ? { key: name } : { key: name, n })
  }

  /** Wake officer k (the commander screen's choice). */
  wake (k) {
    this.act({ wake: k })
  }

  /** The officer leaves play for the commander screen. */
  leave () {
    this.act({ leave: true })
  }

  /** The fire key must come up before it fires again. */
  waitRelease (w = true) {
    this.act({ waitRelease: w })
  }

  /** The window's size and the officer's place in it, for the server to stream every character in it. */
  window (width, height, focusX, focusY) {
    this.act({ window: { width, height, focusX, focusY } })
  }

  /** A bulb console's slider ('x' or 'y') set from a pointer height. */
  slider (which, y) {
    this.act({ slider: which, y })
  }

  /** A droid commissioned at the factory desk: port n, model type. */
  commission (port, type) {
    this.act({ commission: { port, type } })
  }

  /** The player's screen mode set: `{ menu }` or `{ scanner }`. */
  mode (mode) {
    this.act({ mode })
  }

  /** The promotion letter read. */
  letterDone () {
    this.act({ letterDone: true })
  }

  /** The game is over for this page (the end sequence shows). */
  over () {
    this.act({ over: true })
  }

  /** NEW: a new game. */
  newGame () {
    this.act({ newGame: true })
  }

  /** A test set-up by name (?test=battlepod). */
  test (name) {
    this.act({ test: name })
  }
}
