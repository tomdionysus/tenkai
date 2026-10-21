import Util from './Util.js'

import Asset from './Asset.js'
import Audio from './Audio.js'
import Entity from './Entity.js'

import Input from './Input.js'

import HasEventsMixin from './HasEventsMixin.js'
import HasEntitiesMixin from './HasEntitiesMixin.js'
import HasScenesMixin from './HasScenesMixin.js'
import StartScreen from './StartScreen.js'

/**
 * GameEngine is the base class for the top level container, mapping the game into a browser.
 * You should extend GameEngine to implement your own game.
 * @extends HasEventsMixin
 * @mixes HasScenesMixin
 * @mixes HasEntitiesMixin
 * @property {!string} targetId The DOM id of the element to target. This element will be replaced with a HTML5 'canvas' element.
 * @property {Assembly} assembly The game's composition root: the default `init` builds its parts and connects (optional)
 * @property {boolean} fullscreen Allow the canvas element to occupy the maximum possible space (optional, default false)
 * @property {boolean} showHUD Show the debug Heads Up Display (HUD)  (optional, default false)
 * @property {integer} x The viewport x-coordinate in pixels (optional, default 0)
 * @property {integer} y The viewport y-coordinate in pixels (optional, default 0)
 * @property {float} scale The current scale (zoom) where 1 = 100% (optional, default 1)
 * @property {integer} minX The minimum viewport x-coordinate in pixels (optional)
 * @property {integer} minY The minimum viewport y-coordinate in pixels (optional)
 * @property {integer} maxX The maximum viewport x-coordinate in pixels (optional)
 * @property {integer} maxY The maximum viewport y-coordinate in pixels (optional)
 * @property {float} globalAlpha The global alpha value (0 to 1) for drawing scenes (optional, default 1)
 * @property {boolean} enableScroll Enable mouse scrolling (optional, default true)
 * @property {boolean} enableZoom Enable mouse zooming (optional, default true)
 * @property {integer} width The width of the viewport in pixels (readonly)
 * @property {integer} height The height of the viewport in pixels (readonly)
 * @property {number} stepRate Game steps per second (optional, default 60). See [update()]{@link GameEngine#update}.
 * @property {boolean} pixelated Draw images without smoothing, for pixel art (optional, default false)
 * @property {object} keys Key bindings for [input]{@link Input#bind} (optional)
 * @property {boolean|object} startScreen Before init, show a screen asking the player to click or press a key,
 * which browsers require before a page may play sound: `true`, or `{ title, subtitle, prompt, background, color,
 * font, titleFont, subtitleFont, logo, logoColor, logoHeight }` (optional, default none). See [showStartScreen()]{@link GameEngine#showStartScreen}.
 * @property {AudioContext} audioContext The shared audio context, created and resumed by
 * [unlockAudio()]{@link GameEngine#unlockAudio} (optional)
 * @property {boolean} audioUnlocked Whether the player has started the game, so sound may play (readonly)
 */
class GameEngine {
  /**
	* Create a new GameEngine with the specified options.
	* @param {object} options The options for the GameEngine, composed of the properties.

	* @example <caption>To create a GameEngine attached to a specified element in HTML5</caption>
<div id='game' width="1200" height="960"></div>
<script type="module">
	import { GameEngine } from 'tenkai'
	var game = new GameEngine({ targetId: 'game', fullscreen: true, showHUD: true });
	game.start();
</script>
	*/
  constructor (options = {}) {
    // Has Events
    HasEventsMixin(this, options)

    // Has a collection of Scenes
    HasScenesMixin(this, options)

    // Has a collection of Entities
    HasEntitiesMixin(this, options)

    // targetId is the DOM id of the element to target. This element will be replaced with a HTML5 'canvas' element.
    this.targetId = options.targetId
    // If fullscreen is true, the element will maximise as much as possible
    this.fullscreen = !!options.fullscreen

    // Show the Debug HUD
    this.showHUD = !!options.showHUD

    // The initial scale where 1 is 100%
    this.scale = typeof (options.scale) === 'undefined' ? 1 : options.scale

    // The initial coordinates for scrolling
    this.x = options.x || 0
    this.y = options.y || 0

    // The min/max scale values when zoom is enabled
    this.maxScale = options.maxScale

    // A block of a fixed size in game pixels ({ width, height }), kept whole and centred in a full-screen canvas at
    // the largest whole scale that fits (up to maxScale): see recomputeFullScreen
    this.block = options.block || null
    this.onError = options.onError || null
    this.minScale = options.minScale

    // The min/max scroll values when scroll is enabled
    this.minX = options.minX
    this.minY = options.minY
    this.maxX = options.maxX
    this.maxY = options.maxY

    // Global Alpha
    this.globalAlpha = typeof (options.globalAlpha) === 'undefined' ? 1 : options.globalAlpha

    // Enable mouse scrolling/zooming
    this.enableScroll = typeof (options.enableScroll) === 'undefined' ? true : !!options.enableScroll
    this.enableZoom = typeof (options.enableZoom) === 'undefined' ? true : !!options.enableZoom

    // Fixed-step time: game logic and animation advance in steps of 1 / stepRate seconds
    this.stepRate = options.stepRate || 60
    this.time = 0
    this._accumulator = 0
    this._timers = []

    this.pixelated = !!options.pixelated

    // The keyboard, sampled once per step
    this.input = new Input({ bindings: options.keys })

    this.mode = null

    // The screens shown over the game, bottom first (showScreen, hideScreen)
    this.screenStack = []

    // Browsers only let a page start sound after the player does something. With a start screen the engine
    // waits for that click or key press before init, and has an unlocked audio context ready.
    this.startScreen = options.startScreen ? Object.assign({}, options.startScreen === true ? {} : options.startScreen) : null
    /** The game's {@link Assembly}, built and connected by the default `init` (optional). */
    this.assembly = options.assembly || null
    this.audioContext = options.audioContext || null
    this.audioUnlocked = false

    // Private properties
    this._audioDefs = {}
    this._assetDefs = {}

    // Events
    this.defineEvents(['running', 'mouseup', 'mousedown', 'mousemove', 'wheel', 'resize', 'audiounlocked'])
  }

  /**
	* Start the game, loading all {@link Asset}s and {@link Audio}s defined by [addAsset()]{@link GameEngine#addAsset} and [addAudio()]{@link GameEngine#addAudio}, bind to the HTML element, call [init()]{@link GameEngine#init} and start the renderer.
	*
	* @param {function} callback The callback function to invoke when the game has been started (optional)
	*/
  start (callback) {
    console.debug('starting')

    GameEngine.series([
      // Load the assets and the audio side by side
      (cb) => {
        GameEngine.each([(cb2) => this.loadAssets(cb2), (cb2) => this.loadAudio(cb2)], (load, cb2) => load(cb2), cb)
      },
      // Boot Element
      (cb) => { this.bootElement(cb) },
      // Wait for the player on the start screen, if there is one, so sound can play from the start
      (cb) => { this.startScreen ? this.showStartScreen(cb) : cb() },
      // Init: it may call its callback, return a promise, or, if it takes no callback, simply return
      (cb) => {
        var finished = false
        var done = (err) => { if (!finished) { finished = true; cb(err) } }
        var result = this.init(done)
        if (result && result.then) result.then(() => done(), done)
        else if (this.init.length === 0) done()
      }
    ],
    (err) => {
      if (err) {
        console.error('error while starting', err)
        if (callback) callback(err)
        return
      }
      this.running = true

      setTimeout(() => this._tick(), 0)
      console.debug('started')
      this.trigger('running', this)
      if (callback) callback()
    })
  }

  /**
   * Run `work(item, done)` for every item (an array, or an object's values) side by side, and call `callback` once:
   * with the first error, or with null when every item is done (at once when there are none).
   * @param {Array|object} items
   * @param {function} work `work(item, done)`, `done(err)` when the item is finished
   * @param {function} callback (optional)
   */
  static each (items, work, callback) {
    var list = Array.isArray(items) ? items : Object.values(items || {})
    var left = list.length
    var finished = false
    var finish = (err) => {
      if (finished) return
      finished = true
      if (callback) callback(err || null)
    }
    if (!left) return finish()
    for (var item of list) {
      work(item, (err) => {
        if (err) return finish(err)
        if (--left === 0) finish()
      })
    }
  }

  /**
   * Run steps one after another, each `step(done)`, and call `callback` once: with the first error (the steps after
   * it not run), or with null when the last is done.
   * @param {function[]} steps
   * @param {function} callback (optional)
   */
  static series (steps, callback) {
    var i = 0
    var next = (err) => {
      if (err || i >= steps.length) {
        if (callback) callback(err || null)
        return
      }
      steps[i++](next)
    }
    next()
  }

  /**
   * Show the start screen (a {@link StartScreen} from the `startScreen` option) and wait for a click, tap or
   * key press on it, then unlock audio and continue. Called by [start()]{@link GameEngine#start} when the
   * `startScreen` option is set.
   * @param {function} callback Called once the player has started the game
   */
  showStartScreen (callback) {
    this.startScreenView = new StartScreen(this.startScreen).show({
      element: this.element,
      window: this.window,
      document: this.document,
      onStart: () => {
        this.unlockAudio()
        callback()
      }
    })
  }

  /**
   * Create or resume the shared [audioContext]{@link GameEngine#audioContext} and mark audio as unlocked.
   * It must run inside a click, tap or key handler; the start screen calls it for you. Pass the context to
   * a {@link SoundManager} with `new SoundManager({ context: game.audioContext })`.
   * @returns {AudioContext} The context, or null where the browser has no Web Audio
   */
  unlockAudio () {
    var win = this.window || (typeof window !== 'undefined' ? window : null)
    var AudioContext = win && (win.AudioContext || win.webkitAudioContext)
    if (!this.audioContext && AudioContext) this.audioContext = new AudioContext()
    if (this.audioContext && this.audioContext.state === 'suspended') this.audioContext.resume()
    this.audioUnlocked = true
    this.trigger('audiounlocked', this)
    return this.audioContext
  }

  /**
	* Set the global alpha for drawing.
	* @param {float} ga The Global alpha value 0 - 1
	*/
  setGlobalAlpha (ga) {
    this.globalAlpha = ga
  }

  /**
	* Init is called after asset and audio loading. Override it to create your Scenes, Entities and other game
	* objects. It can be written three ways: taking a `callback` and calling it when done, as an `async`
	* method, or taking no arguments and simply returning.
	* @param {function} callback Call when done, with an error to abort the start (optional)
	*/
  init (callback) {
    if (this.assembly) {
      this.assembly.start(this).then(() => callback(), (error) => callback(error || new Error('the assembly failed')))
      return
    }
    callback()
  }

  /**
	* Called once per game step, before animation and drawing, with the step's length in seconds. Override it
	* for game logic. Steps happen at a fixed rate (`stepRate`, default 60 per second), whatever the
	* display's frame rate, so logic and animation stay in step with each other. The default runs the
	* current mode's `update(dt)`.
	* @param {number} dt The length of a step in seconds
	*/
  update (dt) {
    if (this.mode && this.mode.update) this.mode.update(dt)
  }

  /**
	* Called once per drawn frame, after the frame's steps (none, one or several) and before drawing, with the
	* seconds since the last frame (at most a quarter of a second). Override it for what should follow the
	* display rather than the steps: a view turned by the mouse, a camera eased toward its target. Game logic
	* stays in [update()]{@link GameEngine#update}, where it runs at the fixed rate. The default runs the current
	* mode's `beforeDraw(dt)`.
	* @param {number} dt Seconds since the last frame
	*/
  beforeDraw (dt) {
    if (this.mode && this.mode.beforeDraw) this.mode.beforeDraw(dt)
  }

  /**
	* Switch to a mode: an object for one state of the game, such as a title screen or play. Its optional
	* methods are `enter()` and `exit()`, called on switching, `update(dt)`, called each step by the default
	* [update()]{@link GameEngine#update}, `beforeDraw(dt)`, called each drawn frame by the default
	* [beforeDraw()]{@link GameEngine#beforeDraw}, and `draw(context)`, called each frame over everything else.
	* @param {object} mode
	*/
  setMode (mode) {
    var previous = this.mode
    if (previous && previous.exit) previous.exit()
    this.mode = mode
    if (mode && mode.enter) mode.enter(previous)
  }

  /**
	* Call a function after some game time. Timers pause with the game and run in step with update and
	* animation.
	* @param {number} seconds Game time to wait
	* @param {function} fn
	* @returns {object} The timer, with `cancel()`
	*/
  after (seconds, fn) {
    var timer = { at: this.time + seconds, fn, cancel: () => { timer.cancelled = true } }
    this._timers.push(timer)
    return timer
  }

  /**
	* Call a function repeatedly, every so much game time.
	* @param {number} seconds Game time between calls
	* @param {function} fn
	* @returns {object} The timer, with `cancel()`
	*/
  every (seconds, fn) {
    var timer = this.after(seconds, () => {
      fn()
      if (!timer.cancelled) { timer.at += seconds; this._timers.push(timer) }
    })
    return timer
  }

  /** Cancel every timer. */
  clearTimers () {
    for (var t of this._timers) t.cancelled = true
    this._timers = []
  }

  _runTimers () {
    var due = this._timers.filter((t) => t.at <= this.time + 1e-9)
    if (!due.length) return
    this._timers = this._timers.filter((t) => t.at > this.time + 1e-9)
    due.sort((a, b) => a.at - b.at)
    for (var t of due) if (!t.cancelled) t.fn()
  }

  /**
	* Stop the game engine.
	*/
  stop () {
    this.running = false
  }

  /**
	* Add an asset definition. Note that the {@link Asset} resource will not be created until [start()]{@link GameEngine#start} is called.
	* @param {String} name Asset Name
	* @param {String} src Source filename
	*/
  addAsset (name, src) {
    this._assetDefs[name] = src
  }

  /**
	* Get the {@link Asset} with the specified name.
	* @param {String} name Asset Name
	* @returns {Asset} The Asset with the specified name, or null
	* @throws {Exception} Will throw 'Asset not found' if the Asset has not been loaded
	*/
  getAsset (name) {
    if (!this.assets[name]) throw 'Asset not found: ' + name
    return this.assets[name]
  }

  /**
	* Add an audio definition. Note that the {@link Audio} resource will not be created until [start()]{@link GameEngine#start} is called.
	* @param {String} name Audio Name
	* @param {String} src Source filename
	* @param {String} type MIME type
	*/
  addAudio (name, src, type) {
    this._audioDefs[name] = { src: src, type: type }
  }

  /**
	* Get the {@link Audio} with the specified name.
	* @param {String} name Audio Name
	* @returns {Audio} The Audio with the specified name, or null
	* @throws {Exception} Will throw 'Audio not found' if the Audio has not been loaded
	*/
  getAudio (name) {
    if (!this.audio[name]) throw 'Audio not found: ' + name
    return this.audio[name]
  }

  /**
	* Create and Load all defined {@link Asset}s.
	* @param {function} callback The callback function to invoke when all assets have been loaded (optional)
	*/
  loadAssets (callback) {
    console.debug('loading assets')
    this.assets = {}
    for (var i in this._assetDefs) {
      this.assets[i] = new Asset({ name: i, src: this._assetDefs[i] })
    }

    GameEngine.each(this.assets, (asset, cb) => { asset.load(cb) }, callback)
  }

  /**
	* Create and Load all defined {@link Audio}s.
	* @param {function} callback The callback function to invoke when all assets have been loaded (optional)
	*/
  loadAudio (callback) {
    console.debug('loading audio')
    this.audio = {}
    for (var i in this._audioDefs) {
      this.audio[i] = new Audio({ name: i, src: this._audioDefs[i].src, type: this._audioDefs[i].type })
    }

    GameEngine.each(this.audio, (audio, cb) => { audio.load(cb) }, callback)
  }

  /**
	* Boot the GameEngine into an HTML 'canvas' element, and replace the DOM element specified by {@link GameEngine.targetId} with it
	* @param {function} callback The callback function to invoke when the element has been replaced (optional)
	*/
  bootElement (callback) {
    this.target = document.getElementById(this.targetId)
    this.element = document.createElement('canvas')
    this.document = this.target.ownerDocument
    this.window = this.document.defaultView || this.document.parentWindow

    if (this.fullscreen) {
      this.recomputeFullScreen()
      this.window.addEventListener('resize', Util.debounce(() => { this.recomputeFullScreen() }, 100))
    } else {
      this.element.width = this.target.getAttribute('width')
      this.element.height = this.target.getAttribute('height')
    }

    this.element.classList.add('gamescreen')
    if (this.pixelated) this.element.style.imageRendering = 'pixelated'
    this.target.parentNode.replaceChild(this.element, this.target)
    // A key goes to the top screen first (before the keyboard's sampling): a name typed into a screen
    this.window.addEventListener('keydown', (e) => this.keyToScreen(e), true)

    this.width = this.element.width / this.scale
    this.height = this.element.height / this.scale

    this._bindMouseWheel()

    if (callback) callback()
  }

  /**
   * Use an element as the canvas without booting from the page: it is drawn on, its size taken, and its mouse
   * events bound as `start` binds them. For running a game where there is no page (a check in Node, with a stand-in
   * element whose `addEventListener` keeps the listeners so the check can call them); `step` and `draw` then drive
   * it.
   * @param {object} element A canvas, or anything with its `width`, `height`, `getContext` and `addEventListener`
   * @returns {GameEngine} The engine
   */
  attach (element) {
    this.element = element
    this.width = element.width / this.scale
    this.height = element.height / this.scale
    this._bindMouseWheel()
    return this
  }

  /**
   * A key event given to the top screen's `key(event)`, when it has one: a screen that takes it (returns true) keeps
   * it from the keyboard's sampling and the browser. Returns whether a screen took it.
   * @param {KeyboardEvent} event
   */
  keyToScreen (event) {
    var screen = this.topScreen
    if (!screen || !screen.visible || typeof screen.key !== 'function') return false
    if (!screen.key(event)) return false
    if (event.preventDefault) event.preventDefault()
    if (event.stopPropagation) event.stopPropagation()
    return true
  }

  /**
	* Recompute the [width]{@link GameEngine.width} and [height]{@link GameEngine.height} from the window's size
	*/
  recomputeFullScreen () {
    this.element.width = this.window.innerWidth
    this.element.height = this.window.innerHeight
    if (this.block) return this.fitBlock()
    this.width = Math.round(this.element.width / this.scale)
    this.height = Math.round(this.element.height / this.scale)
    this.trigger('resize', this)
  }

  /**
   * With the `block` option: the largest whole scale at which the block fits the canvas (at least 1, at most
   * `maxScale`), the canvas's size in game pixels at that scale (`width`, `height`), and the block centred in it
   * (`x`, `y`: where the game's coordinates, the block's, start in the canvas). Then `resize` is triggered. A game
   * draws its fixed screens in the block's coordinates, and fills the rest of the canvas (`windowRect`) as it likes.
   */
  fitBlock () {
    var b = this.block
    var fit = Math.floor(Math.min(this.element.width / b.width, this.element.height / b.height))
    this.scale = Math.max(1, this.maxScale ? Math.min(this.maxScale, fit) : fit)
    this.width = this.element.width / this.scale
    this.height = this.element.height / this.scale
    this.x = Math.floor((this.width - b.width) / 2)
    this.y = Math.floor((this.height - b.height) / 2)
    this.trigger('resize', this)
  }

  /** The whole canvas in the game's coordinates: { x, y, width, height } (with `block`, x and y are 0 or less). */
  get windowRect () {
    return { x: -this.x, y: -this.y, width: this.width, height: this.height }
  }

  _bindMouseWheel () {
    if (this.enableScroll || this.enableZoom) {
      this.element.addEventListener('wheel', (e) => this._panZoom(e), { passive: false })
    } else {
      this.element.addEventListener('wheel', (e) => this._wheel(e), { passive: false })
    }

    this.element.addEventListener('mousemove', (e) => this._move(e), false)
    this.element.addEventListener('mousedown', (e) => {
      this._setMouseCoords(e)
      // Which button (MouseEvent.button: 0 left, 2 right), for a screen's click to ask
      this.mouseButton = e.button || 0
      // The top visible screen takes the click first (unless it falls through, Screen.covers); the game sees it
      // only if the screen does not
      var screen = this.topScreen
      if (screen && screen.covers(this.mouseX, this.mouseY) && screen.click(this.mouseX, this.mouseY)) return
      this.trigger('mousedown', this, e)
    })
    this.element.addEventListener('mouseup', (e) => {
      this._setMouseCoords(e)
      // The top visible screen sees the release (a pressed button acts), then the game
      var screen = this.topScreen
      if (screen && screen.mouseUp) screen.mouseUp(this.mouseX, this.mouseY)
      this.trigger('mouseup', this, e)
    })
  }

  /**
   * Show a {@link Screen} over the game, on top of any already shown (it moves to the top if it was shown already).
   * @param {Screen} screen
   * @returns {Screen} The screen
   */
  showScreen (screen) {
    this.hideScreen(screen)
    screen.parent = this
    // Where the pointer is as the screen opens, until it moves
    screen.pointer = screen.local(this.mouseX || 0, this.mouseY || 0)
    this.screenStack.push(screen)
    return screen
  }

  /**
   * Take a {@link Screen} off the stack (nothing happens if it is not on it).
   * @param {Screen} screen
   */
  hideScreen (screen) {
    var i = this.screenStack.indexOf(screen)
    if (i >= 0) this.screenStack.splice(i, 1)
  }

  /** The top visible screen, which takes clicks first, or null. */
  get topScreen () {
    for (var i = this.screenStack.length - 1; i >= 0; i--) if (this.screenStack[i].visible) return this.screenStack[i]
    return null
  }

  /** Whether this is a GameEngine, for scenes and entities finding the game they belong to. */
  get isGameEngine () { return true }

  /** The length of a step in seconds. */
  get stepTime () { return 1 / this.stepRate }

  _tick () {
    // The next frame is asked for first: an error in this one is reported and the game goes on
    if (this.running) window.requestAnimationFrame(this._tick.bind(this), 0)
    var context = this.element.getContext('2d')
    try {
      // Run as many fixed steps as the time since the last frame holds. At most a quarter of a second is
      // caught up, so a stalled or background tab does not fast-forward the game when it returns.
      var now = Date.now()
      if (this._lastTick) this._accumulator += Math.min((now - this._lastTick) / 1000, 0.25)
      this._lastTick = now
      var step = this.stepTime
      while (this._accumulator >= step - 1e-6) {
        this._accumulator -= step
        this.step(step)
      }
      this.beforeDraw(this._lastFrame ? Math.min((now - this._lastFrame) / 1000, 0.25) : 0)
      this._lastFrame = now
      this.draw(context)
    } catch (e) {
      // A draw stopped part way may leave the context saved and transformed
      if (context.reset) context.reset()
      else context.setTransform(1, 0, 0, 1, 0, 0)
      this.reportError(e)
    }
  }

  /**
   * An error in a frame (a step or the drawing): given to the `onError` option, or written to the console, once
   * for each different message, so a fault in one part of a game does not stop the rest or fill the console.
   * @param {Error} error
   */
  reportError (error) {
    if (!this._reported) this._reported = new Set()
    var key = String(error && error.message)
    if (this._reported.has(key)) return
    this._reported.add(key)
    if (this.onError) this.onError(error)
    else if (typeof console !== 'undefined') console.error(error)
  }

  /**
   * Run one game step: sample input, call [update()]{@link GameEngine#update}, run due timers, then
   * advance animation. The frame loop calls this; call it yourself to drive the game in tests.
   * @param {number} dt The step's length in seconds (optional, default one step)
   */
  step (dt = this.stepTime) {
    this.input.beginStep()
    this.time += dt
    this.update(dt)
    for (var screen of this.screenStack.slice()) if (screen.visible) screen.update(dt, this.input)
    this._runTimers()
    this.animateScenes(dt * 1000)
    this.animateEntities(dt * 1000)
  }

  /**
   * Draw a frame: clear to black, then the scenes, the engine's own entities and the mode, through the
   * viewport.
   * @param {CanvasRenderingContext2D} context
   */
  draw (context) {
    context.imageSmoothingEnabled = !this.pixelated
    context.fillStyle = 'black'
    context.fillRect(0, 0, this.element.width, this.element.height)

    context.save()
    context.scale(this.scale, this.scale)
    context.translate(this.x, this.y)
    context.globalAlpha = this.globalAlpha
    if (!this._sceneOrderMap) this.sortScenesZ()
    this.drawScenes(context)
    this.drawEntities(context)
    if (this.mode && this.mode.draw) this.mode.draw(context)
    for (var under of this.screenStack) if (under.under) under.draw(context)
    this.drawOver(context)
    for (var screen of this.screenStack) if (!screen.under) screen.draw(context)
    this.drawTop(context)
    context.restore()

    if (this.showHUD) this._drawHUD(context)
  }

  /**
   * The game's own drawing over its scenes, entities and mode and under its screens (a HUD a menu covers), in the
   * engine's coordinates (scaled and moved as the scenes are). Does nothing; override it.
   * @param {CanvasRenderingContext2D} context
   */
  drawOver (context) {}

  /**
   * The game's own drawing over everything, its screens too (a pointer of its own, as old games drew theirs), in
   * the engine's coordinates. Does nothing; override it.
   * @param {CanvasRenderingContext2D} context
   */
  drawTop (context) {}

  // Event Handlers
  _panZoom (e) {
    if (e.shiftKey && this.enableZoom) {
      var f = e.deltaY / 100
      this.scale = this.scale + f

      if (this.minScale) this.scale = Math.max(this.scale, this.minScale)
      if (this.maxScale) this.scale = Math.min(this.scale, this.maxScale)

      // Update Width/Height
      var ow = this.width; var oh = this.height
      this.width = this.element.width / this.scale
      this.height = this.element.height / this.scale

      // Update x and y to centre zoom
      this.x = this.x - (ow - this.width) / 2
      this.y = this.y - (oh - this.height) / 2
    } else if (this.enableScroll) {
      this.x += e.deltaX
      this.y += e.deltaY
    }

    // Limits?
    this._enforceScrollLimits()

    // Correct Mouse Coords
    this._setMouseCoords(e)

    // Redraw Everything

    // Prevent DOM Stuff
    e.preventDefault()
    e.stopPropagation()
  }

  /**
   * The wheel when the engine neither pans nor zooms: the game's own (`wheel` event, with the DOM event), and the
   * page kept still under the canvas while the game listens.
   */
  _wheel (e) {
    if (!this.getEventListeners('wheel').length) return
    e.preventDefault()
    this.trigger('wheel', this, e)
  }

  _enforceScrollLimits () {
    if (this.minX !== undefined) this.x = Math.max(this.minX * this.scale, this.x)
    if (this.minY !== undefined) this.y = Math.max(this.minY * this.scale, this.y)
    if (this.maxX !== undefined) this.x = Math.min(this.maxX / this.scale, this.x)
    if (this.maxY !== undefined) this.y = Math.min(this.maxY / this.scale, this.y)
  }

  _move (e) {
    this._setMouseCoords(e)

    // The top visible screen sees the pointer move (a pressed button dragged), then the game
    var screen = this.topScreen
    if (screen && screen.mouseMove) screen.mouseMove(this.mouseX, this.mouseY)
    this.trigger('mousemove', this, e)

    // Prevent DOM Stuff
    e.preventDefault()
    e.stopPropagation()
  }

  /**
   * Where a mouse event is in the game's coordinates: from page coordinates to canvas pixels, allowing for where the
   * canvas is on the page and any CSS scaling of it, then through `scale` and the viewport offset. The event's own
   * place, for a handler that runs after later events have moved the pointer (`mouseX` is then the latest).
   * @param {MouseEvent} e
   * @returns {{x: number, y: number}}
   */
  pointAt (e) {
    var px = e.x
    var py = e.y
    if (e.clientX !== undefined && this.element && this.element.getBoundingClientRect) {
      var rect = this.element.getBoundingClientRect()
      px = (e.clientX - rect.left) * this.element.width / rect.width
      py = (e.clientY - rect.top) * this.element.height / rect.height
    }
    return { x: (px / this.scale) - this.x, y: (py / this.scale) - this.y }
  }

  _setMouseCoords (e) {
    var p = this.pointAt(e)
    this.mouseX = p.x
    this.mouseY = p.y
  }

  _drawHUD (context) {
    context.save()
    context.font = '14px Arial'
    context.fillStyle = 'white'
    context.fillText(
      'Screen (X: ' + Math.round(this.x) +
			' Y: ' + Math.round(this.y) +
			' W: ' + Math.round(this.width) +
			' H: ' + Math.round(this.height) + ')' +
			' Zoom: ' + Math.round(this.scale * 100) + '%' +
			' Mouse (X: ' + Math.round(this.mouseX) + ' Y: ' + Math.round(this.mouseY) + ')' +
			' Limits Min: (X: ' + Math.round(this.minX / this.scale) + ', Y: ' + Math.round(this.minY / this.scale) + ')' +
			' Limit Max: (X: ' + Math.round(this.maxX * this.scale) + ', Y: ' + Math.round(this.maxY * this.scale) + ')'
      , 10, 20)
    context.restore()
  }
}

export default GameEngine
