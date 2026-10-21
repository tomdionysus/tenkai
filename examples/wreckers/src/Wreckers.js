// Wreckers (Audiogenic, 1991), remade on Tenkai. The station, its walls and the officer's movement come from the
// original, exported by tools/export.py; see TODO/COMPLETED/03d-wreckers.md for how the original works. The game itself runs
// in the Node server (server/index.mjs): this page is a client of it over a WebSocket, found in the background
// (connect), or chosen on the config screen when none answers. This class is the engine's options and the order
// of a frame; the parts (built by src/ClientAssembly.js) do the work.
import { GameEngine, Page } from '../../../index.js'
import { AssetLoader } from './AssetLoader.js'
import { ClientAssembly } from './ClientAssembly.js'

const NEXT_GAME = 'wreckers-next-game'

export class Wreckers extends GameEngine {
  /**
   * @param {object} options
   * @param {Page} options.page The page's globals (a Tenkai Page)
   */
  constructor ({ page = new Page({ window }) } = {}) {
    super({
      targetId: 'game',
      enableScroll: false,
      enableZoom: false,
      pixelated: true,
      // The canvas fills the window, the original's 320 x 200 screen a block centred in it at up to 3 screen pixels a
      // game pixel (Tenkai's block layout; the rest is src/Layout.js)
      fullscreen: true,
      block: { width: 320, height: 200 },
      maxScale: 3,
      scale: 3,
      // Sound needs a click or key first: the browser's rule
      startScreen: { title: 'WRECKERS', year: 1991, publisher: 'AUDIOGENIC SOFTWARE', cover: 'assets/cover.jpg' },
      keys: {
        // The arrows, or WASD the same way
        up: ['ArrowUp', 'KeyW'],
        down: ['ArrowDown', 'KeyS'],
        left: ['ArrowLeft', 'KeyA'],
        right: ['ArrowRight', 'KeyD'],
        fire: ['Space', 'ControlLeft', 'ControlRight', 'KeyX'],
        // The map screen: Tab (in the original, choosing a droid slot opens it: F1-F10 here too)
        map: ['Tab'],
        slot1: ['F1'], slot2: ['F2'], slot3: ['F3'], slot4: ['F4'], slot5: ['F5'],
        slot6: ['F6'], slot7: ['F7'], slot8: ['F8'], slot9: ['F9'], slot10: ['F10'],
        // Leaving a console screen: the quit icon's key
        quit: ['KeyQ', 'Escape'],
        // The commander screen's select buttons, by key
        one: ['Digit1'],
        two: ['Digit2'],
        three: ['Digit3'],
        // The original's M: the message archive, except on the map with a droid selected, where it is move (pick a
        // room for its orders: the '>' icon); see src/PlayInput.js
        archive: ['KeyM'],
        // View Droid on the map
        view: ['KeyV'],
        // Space alone (leaving a terminal or the letter)
        space: ['Space'],
        // The game control menu (the lifeforce panel's key) and the long range scanner (the scanner panel's)
        gameMenu: ['KeyG'],
        longRange: ['KeyB']
      }
    })
    this.page = page
    this.loader = new AssetLoader(page)
    this.loader.register(this)
    this.seenTick = -1
    this.clicked = false
    this.wakeAsked = null
    this.serverClosed = false
  }

  async init () {
    const loaded = await this.loader.load((name) => this.getAsset(name))
    const parts = new ClientAssembly(Object.assign({ game: this, page: this.page }, loaded)).build()
    // The parts, by what the frame does with them
    this.sound = parts.sound
    this.station = parts.station
    this.link = parts.link
    this.finder = parts.finder
    this.orders = parts.orders
    this.view = parts.view
    this.text = parts.text
    this.archive = parts.archive
    this.ticker = parts.ticker
    this.gauges = parts.gauges
    this.hud = parts.hud
    this.layout = parts.layout
    this.stationView = parts.stationView
    this.camera = parts.camera
    this.characters = parts.characters
    this.spray = parts.spray
    this.podHum = parts.podHum
    this.slots = parts.slots
    this.arrows = parts.arrows
    this.screens = parts.screens
    this.dossier = parts.dossier
    this.commanderMenu = parts.commanderMenu
    this.seatScreens = parts.seatScreens
    this.scanner = parts.scanner
    this.menu = parts.menu
    this.playInput = parts.playInput
    this.panelButtons = parts.panelButtons
    this.events = parts.events
    this.frontEnd = parts.frontEnd
    this.keys = parts.keys
    this.message = ''
    // A press where it happened (the engine passes its events on at its next step): the front end's, or the game's
    this.on('mousedown', (engine, e) => {
      if (this.frontEnd.showing) return this.frontEnd.send('click')
      const p = e ? this.pointAt(e) : { x: this.mouseX, y: this.mouseY }
      this.click(p.x, p.y)
    })
    this.applyLayout()
    this.on('resize', () => this.applyLayout())
    this.connect()
    this.stationView.centerOn(this.officer.world, this.layout.focusX, this.layout.focusY)
    for (const screen of parts.seatScreenList) this.showScreen(screen)
    // A new game starts on the commander screen, all three asleep (as the game's start-up opens it), to tune 0
    this.commanderOpen = true
    // Test set-ups by address (?test=battlepod), for trying a feature without playing up to it
    this.test = new URLSearchParams(this.page.search).get('test')
    // The title sequence first, unless this is a next game (the original never shows the title again) or a test set-up
    if (this.serverClosed) this.commanderOpen = true
    else if (this.nextGame() || this.test || /[?&]notitle\b/.test(this.page.search)) this.sound.playTune(0)
    else {
      this.frontEnd.title()
      this.commanderMenu.visible = false
    }
  }

  // Whether this page follows a game that ended (the title is skipped)
  nextGame () {
    try {
      const again = this.page.window.sessionStorage.getItem(NEXT_GAME) === '1'
      this.page.window.sessionStorage.removeItem(NEXT_GAME)
      return again
    } catch (e) {
      return false
    }
  }

  // ---- The window, the server ----

  // The window's size: the scale, where the original's screen sits in it, the view filling it
  applyLayout () {
    const l = this.layout
    // The engine has fitted the block (its scale, the window's size, the block's place): the panel and view follow
    l.fit(this)
    const v = l.view
    Object.assign(this.stationView, { x: v.x, y: v.y, clip: [[0, 0], [v.width, 0], [v.width, v.height], [0, v.height]] })
    // Characters on the same grid as the camera (one device pixel), so the officer keeps still as it follows
    this.stationView.snap = 1 / this.scale
    this.sendWindow()
  }

  // The window's size and the officer's place in it, for the server to stream every character in it
  sendWindow () {
    if (!this.link.net || !this.link.net.player) return
    const l = this.layout
    this.orders.window(Math.ceil(l.width), Math.ceil(l.height), l.focusX, l.focusY)
  }

  // Find the game's server (Tenkai's ServerFinder): ?server=..., this page's own /game, then the address chosen
  // last; with none answering, the config screen until one does, which is kept for next time
  async connect () {
    const found = await this.finder.find()
    this.link.connect(found.socket, found.address)
  }

  // The server has gone (stopped, or the connection lost): the game is over for this page, the sound stops, and the
  // config screen offers to connect again (to the same server or another), starting the page afresh
  async serverGone () {
    if (this.serverClosed) return
    this.serverClosed = true
    if (this.sound) this.sound.silence()
    await this.finder.lost(this.link.address)
    // The page afresh, title and all (only a new game after a game over skips the title, as the original does)
    this.page.reload()
  }

  // The server's welcome: the station as it is, then the window for it to stream
  welcomed (client) {
    this.received(client, [])
    this.sendWindow()
  }

  // A message from the server: after a tick, where things were (to draw between ticks), then the station as it is
  // now, its events, and this page's own step of the tick; after an action, the station and its events only
  received (client, events) {
    const ticked = client.tick !== this.seenTick
    if (ticked && this.seenTick >= 0) this.camera.tick(this.outside.active ? this.outside.scroll : null, this.droidCamera)
    this.station.restore(client.state.places[0])
    // A new game on the server (another player started it after this one ended): this page joins it at the
    // commander screen
    if (this.round !== undefined && this.station.round !== this.round) this.joinedNewGame()
    this.round = this.station.round
    const first = this.seenTick < 0
    this.seenTick = client.tick
    for (const e of events) this.events.handle(e.name, e.data)
    if (ticked && !first) this.afterTick()
  }

  // The page's own step of a tick: the characters' trails, the Battlepod's hum, the map or information screen drawn
  // from the station's state, the droid slots, the terminal typing on, the scanner (after the spores moved)
  afterTick () {
    this.characters.afterTick()
    this.podHum.update(this.me.piloting, this.station.battlepod.fire)
    if (this.screens.open) this.screens.drawTick(this.view.screenState({ x: this.mouseX, y: this.mouseY }))
    this.slots.tick((n) => this.view.slotRecord(n), this.screens.open || this.factoryOpen, this.screens.slot, this.station.droids.rogue, this.station.aliens.tickCount)
    this.seatScreens.afterTick()
  }

  // ---- This player (src/PlayerView.js), for the frame and the frame scripts ----

  /** Any action, as the station's `act` takes it (src/Station.js). */
  act (action) { this.orders.act(action) }

  get number () { return this.view.number }
  get seat () { return this.view.seat }
  get me () { return this.view.me }
  get player () { return this.view.player }
  get zone () { return this.view.zone }
  get outside () { return this.view.outside }
  get over () { return this.view.over }
  get console () { return this.view.console }
  get factoryOpen () { return this.view.factoryOpen }
  get terminalOpen () { return this.view.terminalOpen }
  get droidCamera () { return this.view.droidCamera }
  get body () { return this.me.body }
  get commander () { return this.me.commander }
  get officer () { return this.characters.officer(this.me.k) }
  get battlepod () { return this.station.battlepod }
  get droids () { return this.station.droids }
  get lifts () { return this.station.lifts }
  get shots () { return this.station.shots }
  takenByOther (k) { return this.view.takenByOther(k) }

  // Whether the commander screen shows: the menu on the engine's stack of screens; hidden (still on it) while the
  // front end shows over everything
  get commanderOpen () { return !!this.commanderMenu && this.screenStack.includes(this.commanderMenu) }
  set commanderOpen (v) {
    if (v) this.showScreen(this.commanderMenu)
    else this.hideScreen(this.commanderMenu)
  }

  // ---- What the parts ask of the game ----

  // Ask the server to wake officer k (src/Officer.js); it decides (refused while another player plays him, or he
  // is dead), and once this player's seat has him awake the page's part follows (woken)
  wake (k) {
    this.wakeAsked = k
    this.orders.wake(k)
  }

  // The server has woken the officer asked for: his colours, the commander screen gone, the music stopped, the hum
  // on channel 2 and the wake sound on channel 0
  woken () {
    this.wakeAsked = null
    this.characters.reset()
    this.commanderOpen = false
    this.sound.stopTune()
    this.sound.effect(0x16, 2)
    this.sound.effect(0, 0)
    // After the commander wakes: ?test=battlepod puts him in front of Battlepod bay 0's door (walk down-left, -Y,
    // to go in) with a wave falling on bay 0's sector of the hull
    if (this.test === 'battlepod' || this.test === 'letter') this.orders.test(this.test)
  }

  // The officer has left play: the commander screen (with all three dead, a choice there starts a new game)
  left () {
    this.commanderOpen = true
    this.sound.playTune(0)
  }

  // The promotion letter read: the station's hum back, the wake sound if he stands in his pod
  letterRead () {
    this.orders.letterDone()
    this.frontEnd.stopFade()
    this.sound.stopTune()
    this.sound.effect(0x16, 2)
    if (this.me.podLatch) this.sound.effect(0, 0)
    this.orders.waitRelease()
  }

  // The game is lost: the end texts (a bulb exploded, or the self-destruct)
  lost (kind = 'destruct', bulb = 0) {
    this.orders.over()
    this.frontEnd.ending(kind, bulb)
    this.commanderMenu.visible = false
  }

  // NEW: the game over, and a new game from the commander screen
  newGame () {
    this.orders.newGame()
    this.sound.silence()
    this.restart()
  }

  // A new game: the page again, straight to the commander screen (joining a game that has ended starts a new one
  // on the server)
  restart () {
    try { this.page.window.sessionStorage.setItem(NEXT_GAME, '1') } catch (e) {}
    this.page.reload()
  }

  // A new game started under this page: what it drew between ticks forgotten, the commander screen to choose an
  // officer in it
  joinedNewGame () {
    this.characters.reset()
    this.dossier.close()
    this.commanderOpen = true
    // While the title plays it goes on: the commander screen and its tune follow it
    if (this.frontEnd.showing) return
    this.sound.silence()
    this.sound.playTune(0)
  }

  // Post a message to the status line
  say (text) {
    this.message = text
    this.ticker.post(text)
  }

  // A click, in the original's pointer coordinates (the screen's): the HUD's panel, live on every screen
  click (x, y) {
    this.clicked = true
    this.panelButtons.click(x, y)
  }

  // ---- The frame ----

  update (dt) {
    if (!this.characters) return
    this.commanderMenu.visible = !this.frontEnd.showing
    // The game is held only while the front end, the commander screen or the end shows; under the overlays (the
    // menu, the letter, the consoles...) it goes on
    this.link.freeze(!!(this.frontEnd.showing || this.commanderOpen || this.over))
    if (this.frontEnd.showing) return this.frontEnd.update(dt)
    // The commander screen (mode 8): the game waits for a choice (or, all dead, for a click to start again)
    // (its keys, clicks, the dossier's typing and its drawing are the menu's own: src/CommanderMenu.js)
    if (this.commanderOpen) {
      if (this.wakeAsked !== null && this.view.hasAwake(this.wakeAsked)) this.woken()
      else return this.ticker.update(dt)
    }
    // The game over (lost, or the last officer left): Space, fire or a click goes to the commander screen, where a
    // choice starts a new game
    if (this.over) {
      if (this.input.pressed('fire') || this.clicked) this.commanderOpen = true
      this.clicked = false
      return this.ticker.update(dt)
    }
    // The screens as the server has them (an officer killed with one up has it closed there), then the keys
    this.seatScreens.follow()
    const held = this.playInput.update(this.clicked)
    this.clicked = false
    this.seatScreens.update(dt)
    this.archive.update(dt)
    // What the player holds, for the server; each tick reaches the page as a message (received)
    this.link.net.input(held ? {} : this.keys.read())
    this.ticker.update(dt)
    this.gauges.update(dt)
    // Channel 2: the hum, or the noise of the aliens in the officer's zone
    const ambient = this.view.ambient()
    if (ambient !== null) this.sound.updateAmbient(ambient)
    // The world moves in the original's steps; what is shown slides between them, so the characters and the
    // view move smoothly instead of jumping 4 pixels at a time
    const a = Math.min(1, this.link.fraction())
    this.characters.update(a, this.me)
    const viewing = this.screens.open && this.screens.view
    this.camera.update(a, this.outside.active ? this.outside.scroll : null, viewing ? this.droidCamera : null, this.characters.followed(this.me))
    this.arrows.update(this.view.anyoneOutside && !viewing, this.station.aliens.tickCount)
  }

  // One logic tick, in the original's order (src/StationTick.js)
  logicTick () {
    if (this.link) this.link.tickOnce()
  }

  draw (context) {
    // The officers are seen while the station says so (src/Officer.js)
    if (this.characters) this.characters.showCrew()
    // A full screen, the commander screen or the Battlepod's own view is shown alone: the station view is hidden
    if (this.stationView && this.station) this.stationView.visible = !this.commanderOpen && !this.me.piloting
    if (this.frontEnd && this.frontEnd.showing) {
      context.fillStyle = 'black'
      context.fillRect(0, 0, this.element.width, this.element.height)
      context.save()
      context.imageSmoothingEnabled = false
      context.scale(this.scale, this.scale)
      context.translate(this.x, this.y)
      this.frontEnd.draw(context)
      context.restore()
      return
    }
    super.draw(context)
  }

  // Over the station view and under the page's screens (src/SeatScreen.js; a console or the factory desk under
  // this), in the original's screen coordinates: the spray, then the panel's parts with its halves (the slots and
  // the ticker at the bottom left, the gauges and the scanner panel at the bottom right). The commander screen is
  // shown alone
  drawOver (context) {
    if (!this.ticker || this.commanderOpen) return
    if (!this.console && !this.factoryOpen) this.spray.draw(context, this.station.crew, this.layout.view)
    context.save()
    context.translate(this.layout.leftX, this.layout.panelY)
    this.slots.draw(context)
    this.ticker.draw(context)
    context.restore()
    context.save()
    context.translate(this.layout.rightX, this.layout.panelY)
    this.hud.draw(context)
    context.restore()
  }
}
