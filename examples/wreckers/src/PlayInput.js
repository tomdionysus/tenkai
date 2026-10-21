// The keys of play, one frame at a time: the keys of the original's key table, sent to the server, which applies
// the keys' guard and opens or closes the player's screens (src/SeatKeys.js), with the page's own part (the
// menu's and the scanner's leaving sounds, the menu afresh, the scanner's next battlepod, a slot at the factory
// desk); the menu's and the scanner's own keys while they show; a bulb console's sliders; Space at a terminal; and
// the dead officer's continue.

export class PlayInput {
  /**
   * @param {object} parts
   * @param {Input} parts.input The engine's input
   * @param {Orders} parts.orders
   * @param {PlayerView} parts.view
   * @param {Screens} parts.screens The map and information screens (M means move on the map with a droid)
   * @param {FactoryScreen} parts.factoryScreen An F key at the desk picks a port
   * @param {SeatScreens} parts.seatScreens The menu, the scanner, the letter and their results
   * @param {ConsoleControls} parts.consoleControls
   */
  constructor ({ input, orders, view, screens, factoryScreen, seatScreens, consoleControls }) {
    this.input = input
    this.orders = orders
    this.view = view
    this.screens = screens
    this.factoryScreen = factoryScreen
    this.seatScreens = seatScreens
    this.consoleControls = consoleControls
  }

  /**
   * One frame's keys.
   * @param {boolean} clicked Whether the game was clicked this frame (a click continues as fire does)
   * @returns {boolean} Whether the officer is held standing (the menu shows, or the letter, which reads its own keys)
   */
  update (clicked) {
    this.screenKeys()
    const held = this.seatScreens.holding
    if (this.seatScreens.letter.done) this.gameKeys()
    // Dead: nothing happens by itself; Space, the fire keys or a click bring the commander screen
    if (this.view.player.dead && !held && (this.input.pressed('fire') || clicked)) this.orders.key('continue')
    if (this.view.console) this.consoleControls.keys(this.input, this.view.console)
    // Space leaves a terminal as Q does (the server closes it; SeatScreens.follow has the page's part)
    if (this.view.terminalOpen && this.input.pressed('space')) this.orders.key('quit')
    return held
  }

  // The menu's and the scanner's own keys while they show: Y, N and Space (the main loop's key step leaves either).
  // Y and N are asked of the engine's input by their codes (unbound); Space is the action it is bound to
  screenKeys () {
    const screen = this.seatScreens.showing
    if (!screen) return
    for (const [name, code] of [['KeyY', 'KeyY'], ['KeyN', 'KeyN'], ['space', 'Space']]) {
      if (this.input.pressed(name)) this.seatScreens.result(screen.key(code))
    }
  }

  // The keys of the original's key table
  gameKeys () {
    const pressed = (name) => this.input.pressed(name)
    const s = this.seatScreens
    for (let n = 1; n <= 10; n++) if (pressed('slot' + n)) this.pressSlot(n)
    if (pressed('quit')) {
      if (s.menu.showing) s.result(s.menu.key('KeyQ'))
      if (s.scanner.showing) s.result(s.scanner.key('KeyQ'))
      this.orders.key('quit')
    }
    if (pressed('gameMenu')) {
      if (s.menu.showing) s.openMenuPage()
      this.orders.key('gameMenu')
    }
    if (pressed('longRange')) {
      if (s.scanner.showing) s.result(s.scanner.open())
      this.orders.key('longRange')
    }
    // M: on the map (not View Droid) with a droid selected it is move; otherwise the message archive
    if (pressed('archive')) this.orders.key(this.moving ? 'move' : 'archive')
    for (const key of ['view', 'map']) if (pressed(key)) this.orders.key(key)
  }

  /** Whether M means move: the map screen open, not viewing, and a droid's slot (not the officer's 0) selected. */
  get moving () {
    return this.screens.open && !this.screens.view && this.screens.slot !== 0
  }

  /** A slot chosen (an F key or the HUD): at the factory desk its command port, shown by the desk; otherwise the server's. */
  pressSlot (n) {
    if (this.view.factoryOpen) return this.factoryScreen.open(n)
    this.orders.key('slot', n)
  }
}
