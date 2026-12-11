import Util from './Util.ts'

import Asset from './Asset.ts'
import Audio from './Audio.ts'

import Input from './Input.ts'
import type { InputOptions } from './Input.ts'
import Gamepads from './Gamepads.ts'

import Container from './Container.ts'
import StartScreen from './StartScreen.ts'
import type { StartScreenOptions } from './StartScreen.ts'
import type Screen from './Screen.ts'
import type Assembly from './Assembly.ts'
import type { LoadOptions, Rect, Size } from './types.ts'

/**
 * GameEngine is the base class for the top level container, mapping the game into a browser.
 * You should extend GameEngine to implement your own game.
 *
 * Its events, each a `CustomEvent` (see {@link Container}): `loading` as the assets and audio load, with
 * `{ loaded, total }` in `detail`; `running` when started; `paused` and `resumed`; `resize` when the canvas
 * changes size; `mousedown`, `mouseup` and `mousemove` with the DOM `MouseEvent` in `detail` (after the top screen
 * has seen it); `wheel` with the DOM `WheelEvent` when the engine neither pans nor zooms; `audiounlocked` when
 * the player has started the game.
 * @extends Container
 * @property targetId The DOM id of the element to target. This element will be replaced with a HTML5 'canvas' element.
 * @property assembly The game's composition root: the default `init` builds its parts and connects (optional)
 * @property fullscreen Allow the canvas element to occupy the maximum possible space (optional, default false)
 * @property showHUD Show the debug Heads Up Display (HUD)  (optional, default false)
 * @property x The viewport x-coordinate in pixels (optional, default 0)
 * @property y The viewport y-coordinate in pixels (optional, default 0)
 * @property scale The current scale (zoom) where 1 = 100% (optional, default 1)
 * @property minX The minimum viewport x-coordinate in pixels (optional)
 * @property minY The minimum viewport y-coordinate in pixels (optional)
 * @property maxX The maximum viewport x-coordinate in pixels (optional)
 * @property maxY The maximum viewport y-coordinate in pixels (optional)
 * @property globalAlpha The global alpha value (0 to 1) for drawing scenes (optional, default 1)
 * @property enableScroll The mouse wheel pans the viewport (optional, default false)
 * @property enableZoom Shift with the mouse wheel zooms (optional, default false)
 * @property width The width of the viewport in pixels (readonly)
 * @property height The height of the viewport in pixels (readonly)
 * @property stepRate Game steps per second (optional, default 60). See [update()]{@link GameEngine#update}.
 * @property pixelated Draw images without smoothing, for pixel art (optional, default false)
 * @property hiDPI Draw at the screen's own density: the canvas holds `devicePixelRatio` pixels to each of the page's (optional, default false)
 * @property pixelRatio The canvas's pixels to one of the page's: 1 without `hiDPI` (readonly)
 * @property pauseWhenHidden Pause the game, and suspend the shared audio context, while the page is hidden (optional, default true)
 * @property keys Key bindings for [input]{@link Input#bind} (optional)
 * @property startScreen Before init, show a screen asking the player to click or press a key,
 * which browsers require before a page may play sound: `true`, or `{ title, subtitle, prompt, background, color,
 * font, titleFont, subtitleFont, logo, logoColor, logoHeight }` (optional, default none). See [showStartScreen()]{@link GameEngine#showStartScreen}.
 * @property audioContext The shared audio context, created and resumed by
 * [unlockAudio()]{@link GameEngine#unlockAudio} (optional)
 * @property audioUnlocked Whether the player has started the game, so sound may play (readonly)
 */
class GameEngine extends Container {
  declare targetId: string | undefined
  declare fullscreen: boolean
  declare showHUD: boolean
  declare maxScale: number | undefined
  declare minScale: number | undefined
  /** A block of a fixed size in game pixels, kept whole and centred in a full-screen canvas (see fitBlock). */
  declare block: Size | null
  declare onError: ((error: unknown) => void) | null
  declare minX: number | undefined
  declare minY: number | undefined
  declare maxX: number | undefined
  declare maxY: number | undefined
  declare globalAlpha: number
  declare enableScroll: boolean
  declare enableZoom: boolean
  declare stepRate: number
  /** Game time in seconds, advanced by each step. */
  declare time: number
  declare _accumulator: number
  declare _timers: Timer[]
  declare pixelated: boolean
  /** The keyboard and the gamepads, sampled once per step. */
  declare input: Input
  /** The gamepads, read once per step. */
  declare gamepads: Gamepads
  declare mode: Mode | null
  /** The screens shown over the game, bottom first. */
  declare screenStack: Screen[]
  declare startScreen: StartScreenOptions | null
  declare startScreenView: StartScreen | undefined
  declare assembly: Assembly | null
  declare audioContext: AudioContext | null
  declare audioUnlocked: boolean
  declare _audioDefs: Record<string, { src: string, type?: string }>
  declare _assetDefs: Record<string, { src: string, decode?: boolean }>
  /** Whether the frame loop runs: set by start, cleared by stop. */
  declare running: boolean
  /** The size of the viewport in game pixels. */
  declare width: number
  declare height: number
  declare assets: Record<string, Asset>
  declare audio: Record<string, Audio>
  declare target: HTMLElement
  /** The canvas drawn on. */
  declare element: HTMLCanvasElement
  declare document: Document
  declare window: Window & typeof globalThis
  /** The last mouse position, in game coordinates. */
  declare mouseX: number
  declare mouseY: number
  /** The button of the last press (MouseEvent.button: 0 left, 2 right). */
  declare mouseButton: number
  declare _lastTick: number | undefined
  declare _lastFrame: number | undefined
  declare _reported: Set<string> | undefined
  declare _loading: LoadProgress
  declare hiDPI: boolean
  /** The canvas's pixels to one of the page's: `devicePixelRatio` with the `hiDPI` option, else 1. */
  declare pixelRatio: number
  declare pauseWhenHidden: boolean
  declare _paused: boolean
  declare _hidden: boolean
  declare _soundHeld: boolean
  /** Sound was asked for and may wait for a finger to lift. */
  declare _unlocking: boolean

  /**
   * Create a new GameEngine with the specified options.
   * @param options The options for the GameEngine, composed of the properties.

   * @example <caption>To create a GameEngine attached to a specified element in HTML5</caption>
<div id='game' width="1200" height="960"></div>
<script type="module">
  import { GameEngine } from 'tenkai'
  const game = new GameEngine({ targetId: 'game', fullscreen: true, showHUD: true })
  game.start()
</script>
   */
  constructor (options: GameEngineOptions = {}) {
    super({ x: options.x, y: options.y, scale: options.scale })

    // targetId is the DOM id of the element to target. This element will be replaced with a HTML5 'canvas' element.
    this.targetId = options.targetId
    // If fullscreen is true, the element will maximise as much as possible
    this.fullscreen = !!options.fullscreen

    // Show the Debug HUD
    this.showHUD = !!options.showHUD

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

    // Panning and zooming with the mouse wheel, for a game that asks for it
    this.enableScroll = !!options.enableScroll
    this.enableZoom = !!options.enableZoom

    // Fixed-step time: game logic and animation advance in steps of 1 / stepRate seconds
    this.stepRate = options.stepRate || 60
    this.time = 0
    this._accumulator = 0
    this._timers = []

    this.pixelated = !!options.pixelated

    this.hiDPI = !!options.hiDPI
    this.pixelRatio = 1

    this.pauseWhenHidden = options.pauseWhenHidden ?? true

    // The keyboard and the gamepads, sampled once per step
    this.gamepads = new Gamepads()
    this.input = new Input({ bindings: options.keys, gamepads: this.gamepads })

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
    this._loading = { loaded: 0, total: 0 }
    this._paused = false
    this._hidden = false
    this._soundHeld = false
    this._unlocking = false
  }

  /**
   * Start the game, loading all {@link Asset}s and {@link Audio}s defined by [addAsset()]{@link GameEngine#addAsset} and [addAudio()]{@link GameEngine#addAudio}, bind to the HTML element, call [init()]{@link GameEngine#init} and start the renderer.
   *
   * @param options
   * @param options.signal Gives up the start when it aborts, up to the first frame (optional)
   * @returns When the game runs; rejected with the first error of loading or of `init`, or with the signal's reason
   */
  async start ({ signal }: LoadOptions = {}): Promise<void> {
    console.debug('starting')
    // The assets and the audio side by side
    await Promise.all([this.loadAssets({ signal }), this.loadAudio({ signal })])
    signal?.throwIfAborted()
    this.bootElement()
    // Wait for the player on the start screen, if there is one, so sound can play from the start
    if (this.startScreen) await this.showStartScreen({ signal })
    await this.init()
    signal?.throwIfAborted()

    this.running = true
    setTimeout(() => this._tick(), 0)
    console.debug('started')
    this.emit('running')
  }

  /**
   * Show the start screen (a {@link StartScreen} from the `startScreen` option) and wait for a click, tap or
   * key press on it, then unlock audio and continue. Called by [start()]{@link GameEngine#start} when the
   * `startScreen` option is set.
   * @param options
   * @param options.signal Takes the screen away when it aborts (optional)
   * @returns When the player has started the game; rejected with the signal's reason
   */
  showStartScreen ({ signal }: LoadOptions = {}): Promise<void> {
    return new Promise((resolve, reject) => {
      signal?.throwIfAborted()
      const abort = () => {
        this.startScreenView?.hide()
        reject(signal?.reason)
      }
      signal?.addEventListener('abort', abort)
      this.startScreenView = new StartScreen(this.startScreen || {}).show({
        element: this.element,
        window: this.window,
        document: this.document,
        onStart: () => {
          signal?.removeEventListener('abort', abort)
          this.unlockAudio()
          resolve()
        }
      })
    })
  }

  /**
   * Create or resume the shared [audioContext]{@link GameEngine#audioContext} and mark audio as unlocked.
   * It must run inside a click, tap or key handler; the start screen calls it for you. Pass the context to
   * a {@link SoundManager} with `new SoundManager({ context: game.audioContext })`.
   * @returns The context, or null where the browser has no Web Audio
   */
  unlockAudio (): AudioContext | null {
    var win: (Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext }) | null = this.window || (typeof window !== 'undefined' ? window : null)
    var Context = win && (win.AudioContext || win.webkitAudioContext)
    if (!this.audioContext && Context) this.audioContext = new Context()
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this._unlocking = true
      this.audioContext.resume()
    }
    this.audioUnlocked = true
    this.emit('audiounlocked')
    return this.audioContext
  }

  /**
   * Set the global alpha for drawing.
   * @param ga The Global alpha value 0 - 1
   */
  setGlobalAlpha (ga: number): void {
    this.globalAlpha = ga
  }

  /**
   * Init is called after asset and audio loading. Override it to create your Scenes, Entities and other game
   * objects. It can simply return, or be an `async` method: the game starts when its promise is fulfilled, and
   * an error in it fails the start. The default starts the game's {@link Assembly}, if it has one.
   */
  init (): void | Promise<unknown> {
    if (this.assembly) return this.assembly.start(this)
  }

  /**
   * Called once per game step, before animation and drawing, with the step's length in seconds. Override it
   * for game logic. Steps happen at a fixed rate (`stepRate`, default 60 per second), whatever the
   * display's frame rate, so logic and animation stay in step with each other. The default runs the
   * current mode's `update(dt)`.
   * @param dt The length of a step in seconds
   */
  update (dt: number): void {
    if (this.mode && this.mode.update) this.mode.update(dt)
  }

  /**
   * Called once per drawn frame, after the frame's steps (none, one or several) and before drawing, with the
   * seconds since the last frame (at most a quarter of a second). Override it for what should follow the
   * display rather than the steps: a view turned by the mouse, a camera eased toward its target. Game logic
   * stays in [update()]{@link GameEngine#update}, where it runs at the fixed rate. The default runs the current
   * mode's `beforeDraw(dt)`.
   * @param dt Seconds since the last frame
   */
  beforeDraw (dt: number): void {
    if (this.mode && this.mode.beforeDraw) this.mode.beforeDraw(dt)
  }

  /**
   * Switch to a mode: an object for one state of the game, such as a title screen or play. Its optional
   * methods are `enter()` and `exit()`, called on switching, `update(dt)`, called each step by the default
   * [update()]{@link GameEngine#update}, `beforeDraw(dt)`, called each drawn frame by the default
   * [beforeDraw()]{@link GameEngine#beforeDraw}, and `draw(context)`, called each frame over everything else.
   * @param mode
   */
  setMode (mode: Mode | null): void {
    var previous = this.mode
    if (previous && previous.exit) previous.exit()
    this.mode = mode
    if (mode && mode.enter) mode.enter(previous)
  }

  /**
   * Call a function after some game time. Timers pause with the game and run in step with update and
   * animation.
   * @param seconds Game time to wait
   * @param fn
   * @returns The timer, with `cancel()`
   */
  after (seconds: number, fn: () => void): Timer {
    var timer: Timer = { at: this.time + seconds, fn, cancelled: false, cancel: () => { timer.cancelled = true } }
    this._timers.push(timer)
    return timer
  }

  /**
   * Call a function repeatedly, every so much game time.
   * @param seconds Game time between calls
   * @param fn
   * @returns The timer, with `cancel()`
   */
  every (seconds: number, fn: () => void): Timer {
    var timer = this.after(seconds, () => {
      fn()
      if (!timer.cancelled) { timer.at += seconds; this._timers.push(timer) }
    })
    return timer
  }

  /** Cancel every timer. */
  clearTimers (): void {
    for (var t of this._timers) t.cancelled = true
    this._timers = []
  }

  _runTimers (): void {
    var due = this._timers.filter((t) => t.at <= this.time + 1e-9)
    if (!due.length) return
    this._timers = this._timers.filter((t) => t.at > this.time + 1e-9)
    due.sort((a, b) => a.at - b.at)
    for (var t of due) if (!t.cancelled) t.fn()
  }

  /**
   * Stop the game engine.
   */
  stop (): void {
    this.running = false
  }

  /** Whether the game is paused: by [pause()]{@link GameEngine#pause}, or while the page is hidden. */
  get paused (): boolean { return this._paused || this._hidden }

  /**
   * Pause the game: no steps run, so game time, timers and animation stand still. Frames are still drawn, and the top
   * {@link Screen} still takes clicks and keys, so a pause menu works; its `update` waits with the steps. Sound goes
   * on, for the game to silence as it likes. `paused` is triggered.
   */
  pause (): void {
    this._setPaused(true, this._hidden)
  }

  /**
   * Go on after [pause()]{@link GameEngine#pause}, from where the game was: the time that passed and the keys pressed
   * meanwhile are not counted. `resumed` is triggered, when the page comes back if it is hidden.
   */
  resume (): void {
    this._setPaused(false, this._hidden)
  }

  // The game's own pause and the page's are kept apart, so that coming back to the page leaves a paused game paused
  _setPaused (paused: boolean, hidden: boolean): void {
    const before = this.paused
    this._paused = paused
    this._hidden = hidden
    if (this.paused === before) return
    if (before) {
      this._accumulator = 0
      this.input.forgetPresses()
    }
    this.emit(before ? 'resumed' : 'paused')
  }

  // The page hidden or shown again: pause, and hold the game's audio, and the shared sound if it was playing
  _visibilityChanged (): void {
    const hidden = this.document.hidden
    this._setPaused(this._paused, hidden)
    for (const audio of Object.values(this.audio || {})) {
      if (hidden) audio.hold()
      else audio.release()
    }
    const context = this.audioContext
    if (!context) return
    if (hidden && context.state === 'running') {
      this._soundHeld = true
      context.suspend()
    } else if (!hidden && this._soundHeld) {
      this._soundHeld = false
      context.resume()
    }
  }

  /**
   * Add an asset definition. Note that the {@link Asset} resource will not be created until [start()]{@link GameEngine#start} is called.
   * @param name Asset Name
   * @param src Source filename
   * @param options
   * @param options.decode False for an image the game only uses the element of: see {@link Asset} (default true)
   */
  addAsset (name: string, src: string, { decode }: { decode?: boolean } = {}): void {
    this._assetDefs[name] = { src, decode }
  }

  /**
   * Get the {@link Asset} with the specified name.
   * @param name Asset Name
   * @returns The Asset with the specified name, or null
   * @throws 'Asset not found: <name>' if the Asset has not been loaded
   */
  getAsset (name: string): Asset {
    if (!this.assets[name]) throw new Error('Asset not found: ' + name)
    return this.assets[name]
  }

  /**
   * Add an audio definition. Note that the {@link Audio} resource will not be created until [start()]{@link GameEngine#start} is called.
   * @param name Audio Name
   * @param src Source filename
   * @param type MIME type
   */
  addAudio (name: string, src: string, type?: string): void {
    this._audioDefs[name] = { src: src, type: type }
  }

  /**
   * Get the {@link Audio} with the specified name.
   * @param name Audio Name
   * @returns The Audio with the specified name, or null
   * @throws 'Audio not found: <name>' if the Audio has not been loaded
   */
  getAudio (name: string): Audio {
    if (!this.audio[name]) throw new Error('Audio not found: ' + name)
    return this.audio[name]
  }

  /**
   * Create and Load all defined {@link Asset}s.
   * @param options
   * @param options.signal Cancels the loading when it aborts (optional)
   * @returns When all have loaded; rejected with the first error, or with the signal's reason
   */
  async loadAssets (options: LoadOptions = {}): Promise<void> {
    console.debug('loading assets')
    this.assets = {}
    for (const [name, def] of Object.entries(this._assetDefs)) {
      this.assets[name] = new Asset({ name, src: def.src, decode: def.decode })
    }

    await this._load(Object.values(this.assets), options)
  }

  /**
   * Create and Load all defined {@link Audio}s.
   * @param options
   * @param options.signal Cancels the loading when it aborts (optional)
   * @returns When all have loaded; rejected with the first error, or with the signal's reason
   */
  async loadAudio (options: LoadOptions = {}): Promise<void> {
    console.debug('loading audio')
    this.audio = {}
    for (const [name, def] of Object.entries(this._audioDefs)) {
      this.audio[name] = new Audio({ src: def.src, type: def.type })
      if (this._hidden) this.audio[name].hold()
    }

    await this._load(Object.values(this.audio), options)
  }

  // Load files side by side, with a `loading` event as each is done. What loads at the same time is counted together.
  async _load (files: Array<Asset | Audio>, options: LoadOptions): Promise<void> {
    if (!files.length) return
    if (this._loading.loaded === this._loading.total) this._loading = { loaded: 0, total: 0 }
    const progress = this._loading
    progress.total += files.length
    await Promise.all(files.map(async (file) => {
      await file.load(options)
      progress.loaded++
      this.emit('loading', { loaded: progress.loaded, total: progress.total })
    }))
  }

  /**
   * Boot the GameEngine into an HTML 'canvas' element, and replace the DOM element specified by {@link GameEngine.targetId} with it
   */
  bootElement (): void {
    const target = document.getElementById(this.targetId || '')
    if (!target) throw new Error('No element with the id ' + this.targetId)
    this.target = target
    this.element = document.createElement('canvas')
    this.document = target.ownerDocument
    const win = this.document.defaultView || (this.document as Document & { parentWindow?: Window & typeof globalThis }).parentWindow
    if (!win) throw new Error('The target element is not in a window')
    this.window = win

    const width = Number(target.getAttribute('width'))
    const height = Number(target.getAttribute('height'))
    if (this.fullscreen) {
      this.recomputeFullScreen()
      const fit = Util.debounce(() => { this.recomputeFullScreen() }, 100)
      this.window.addEventListener('resize', () => fit([]))
    } else {
      this._sizeCanvas(width, height)
    }
    if (this.hiDPI) {
      this._watchPixelRatio(() => {
        if (this.fullscreen) return this.recomputeFullScreen()
        this._sizeCanvas(width, height)
        this._sizeView()
        this.emit('resize')
      })
    }

    this.element.classList.add('gamescreen')
    if (this.pixelated) this.element.style.imageRendering = 'pixelated'
    // A finger plays the game: it does not scroll or zoom the page
    this.element.style.touchAction = 'none'
    if (target.parentNode) target.parentNode.replaceChild(this.element, target)
    // A key goes to the top screen first (before the keyboard's sampling): a name typed into a screen
    this.window.addEventListener('keydown', (e) => this.keyToScreen(e), true)
    if (this.pauseWhenHidden) {
      this.document.addEventListener('visibilitychange', () => this._visibilityChanged())
      // The page may have been opened behind another
      this._visibilityChanged()
    }

    this._sizeView()

    this._bindMouseWheel()
  }

  // Size the canvas to so many of the page's pixels, at the screen's density with `hiDPI`
  _sizeCanvas (width: number, height: number): void {
    this.pixelRatio = this.hiDPI ? this.window.devicePixelRatio || 1 : 1
    this.element.width = Math.round(width * this.pixelRatio)
    this.element.height = Math.round(height * this.pixelRatio)
    if (!this.hiDPI) return
    this.element.style.width = width + 'px'
    this.element.style.height = height + 'px'
  }

  // The viewport's size from the canvas's
  _sizeView (): void {
    this.width = this.element.width / this.pixelRatio / this.scale
    this.height = this.element.height / this.pixelRatio / this.scale
  }

  // The density changes with the browser's zoom, or with the window moved to another screen. A query answers for one
  // density only, so each change asks anew.
  _watchPixelRatio (changed: () => void): void {
    const query = this.window.matchMedia('(resolution: ' + (this.window.devicePixelRatio || 1) + 'dppx)')
    query.addEventListener('change', () => {
      changed()
      this._watchPixelRatio(changed)
    }, { once: true })
  }

  /**
   * Use an element as the canvas without booting from the page: it is drawn on, its size taken, and its pointer
   * events bound as `start` binds them. For running a game where there is no page (a check in Node, with a stand-in
   * element whose `addEventListener` keeps the listeners so the check can call them); `step` and `draw` then drive
   * it.
   * @param element A canvas, or anything with its `width`, `height`, `getContext` and `addEventListener`
   * @returns The engine
   */
  attach (element: HTMLCanvasElement): this {
    this.element = element
    this._sizeView()
    this._bindMouseWheel()
    return this
  }

  /**
   * A key event given to the top screen's `key(event)`, when it has one: a screen that takes it (returns true) keeps
   * it from the keyboard's sampling and the browser. Returns whether a screen took it.
   * @param event
   */
  keyToScreen (event: KeyboardEvent): boolean {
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
  recomputeFullScreen (): void {
    this._sizeCanvas(this.window.innerWidth, this.window.innerHeight)
    if (this.block) return this.fitBlock()
    this._sizeView()
    this.width = Math.round(this.width)
    this.height = Math.round(this.height)
    this.emit('resize')
  }

  /**
   * With the `block` option: the largest whole scale at which the block fits the canvas (at least 1, at most
   * `maxScale`), the canvas's size in game pixels at that scale (`width`, `height`), and the block centred in it
   * (`x`, `y`: where the game's coordinates, the block's, start in the canvas). Then `resize` is triggered. A game
   * draws its fixed screens in the block's coordinates, and fills the rest of the canvas (`windowRect`) as it likes.
   * With `hiDPI` a game pixel is a whole number of the canvas's pixels, so the scale may be 1.5 at a density of 2.
   */
  fitBlock (): void {
    var b = this.block
    if (!b) return
    var fit = Math.floor(Math.min(this.element.width / b.width, this.element.height / b.height))
    if (this.maxScale) fit = Math.min(Math.floor(this.maxScale * this.pixelRatio), fit)
    this.scale = Math.max(1, fit) / this.pixelRatio
    this._sizeView()
    this.x = Math.floor((this.width - b.width) / 2)
    this.y = Math.floor((this.height - b.height) / 2)
    this.emit('resize')
  }

  /** The whole canvas in the game's coordinates: { x, y, width, height } (with `block`, x and y are 0 or less). */
  get windowRect (): Rect {
    return { x: -this.x, y: -this.y, width: this.width, height: this.height }
  }

  _bindMouseWheel (): void {
    if (this.enableScroll || this.enableZoom) {
      this.element.addEventListener('wheel', (e) => this._panZoom(e), { passive: false })
    } else {
      this.element.addEventListener('wheel', (e) => this._wheel(e), { passive: false })
    }

    // The mouse, a pen or the first finger. Other fingers are not the mouse's.
    const first = (e: PointerEvent) => e.pointerType !== 'touch' || e.isPrimary
    this.element.addEventListener('pointermove', (e) => { if (first(e)) this._pointerMove(e) })
    this.element.addEventListener('pointerdown', (e) => { if (first(e)) this._press(e) })
    this.element.addEventListener('pointerup', (e) => { if (first(e)) this._release(e) })
    this.element.addEventListener('pointercancel', (e) => { if (first(e)) this._cancelPress(e) })
  }

  // With one button of the mouse held, another pressed or released comes as a move that names it
  _pointerMove (e: PointerEvent): void {
    if (!(e.button >= 0)) return this._move(e)
    // MouseEvent.buttons has the middle and right buttons the other way round from MouseEvent.button
    const bit = [1, 4, 2, 8, 16][e.button]
    if (e.buttons & bit) this._press(e)
    else this._release(e)
  }

  _press (e: PointerEvent): void {
    // A finger comes down with no move before it
    if (!this._isMouse(e)) this._move(e)
    this._setMouseCoords(e)
    // The release is then seen wherever it is
    try {
      this.element.setPointerCapture?.(e.pointerId)
    } catch {
      // Not while the pointer is locked: every event is the canvas's then
    }
    // Which button (MouseEvent.button: 0 left, 2 right), for a screen's click to ask
    this.mouseButton = e.button || 0
    // The top visible screen takes the click first (unless it falls through, Screen.covers); the game sees it
    // only if the screen does not
    var screen = this.topScreen
    if (screen && screen.covers(this.mouseX, this.mouseY) && screen.click(this.mouseX, this.mouseY)) return
    this.emit('mousedown', e)
  }

  _release (e: PointerEvent): void {
    this._setMouseCoords(e)
    // Sound asked for as a finger came down: the browser allows it only as it lifts
    if (!this._isMouse(e) && this._unlocking) {
      this._unlocking = false
      if (this.audioContext?.state === 'suspended') this.audioContext.resume()
    }
    // The top visible screen sees the release (a pressed button acts), then the game
    var screen = this.topScreen
    if (screen && screen.mouseUp) screen.mouseUp(this.mouseX, this.mouseY)
    this.emit('mouseup', e)
  }

  // The browser took the press for itself: a screen's button does not act. The event's place means nothing.
  _cancelPress (e: PointerEvent): void {
    this.topScreen?.letGo()
    this.emit('mouseup', e)
  }

  _isMouse (e: PointerEvent): boolean {
    return !e.pointerType || e.pointerType === 'mouse'
  }

  /**
   * Show a {@link Screen} over the game, on top of any already shown (it moves to the top if it was shown already).
   * @param screen
   * @returns The screen
   */
  showScreen<S extends Screen> (screen: S): S {
    this.hideScreen(screen)
    screen.parent = this
    // Where the pointer is as the screen opens, until it moves
    screen.pointer = screen.local(this.mouseX || 0, this.mouseY || 0)
    this.screenStack.push(screen)
    return screen
  }

  /**
   * Take a {@link Screen} off the stack (nothing happens if it is not on it).
   * @param screen
   */
  hideScreen (screen: Screen): void {
    var i = this.screenStack.indexOf(screen)
    if (i >= 0) this.screenStack.splice(i, 1)
  }

  /** The top visible screen, which takes clicks first, or null. */
  get topScreen (): Screen | null {
    for (var i = this.screenStack.length - 1; i >= 0; i--) if (this.screenStack[i].visible) return this.screenStack[i]
    return null
  }

  /** Whether this is a GameEngine, for scenes and entities finding the game they belong to. */
  get isGameEngine (): true { return true }

  /** The length of a step in seconds. */
  get stepTime (): number { return 1 / this.stepRate }

  _tick (): void {
    // The next frame is asked for first: an error in this one is reported and the game goes on
    if (this.running) window.requestAnimationFrame(this._tick.bind(this))
    var context = this.element.getContext('2d')
    if (!context) return
    try {
      // Run as many fixed steps as the time since the last frame holds. At most a quarter of a second is
      // caught up, so a stalled or background tab does not fast-forward the game when it returns.
      var now = Date.now()
      if (this._lastTick && !this.paused) this._accumulator += Math.min((now - this._lastTick) / 1000, 0.25)
      this._lastTick = now
      var step = this.stepTime
      // A step may pause the game: the ones after it do not run
      while (!this.paused && this._accumulator >= step - 1e-6) {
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
   * @param error
   */
  reportError (error: unknown): void {
    if (!this._reported) this._reported = new Set()
    var key = String(error && (error as { message?: unknown }).message)
    if (this._reported.has(key)) return
    this._reported.add(key)
    if (this.onError) this.onError(error)
    else if (typeof console !== 'undefined') console.error(error)
  }

  /**
   * Run one game step: sample input, call [update()]{@link GameEngine#update}, run due timers, then
   * advance animation. The frame loop calls this; call it yourself to drive the game in tests.
   * @param dt The step's length in seconds (optional, default one step)
   */
  step (dt: number = this.stepTime): void {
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
   * @param context
   */
  draw (context: CanvasRenderingContext2D): void {
    context.imageSmoothingEnabled = !this.pixelated
    context.fillStyle = 'black'
    context.fillRect(0, 0, this.element.width, this.element.height)

    context.save()
    context.scale(this.scale * this.pixelRatio, this.scale * this.pixelRatio)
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
   * @param context
   */
  drawOver (context: CanvasRenderingContext2D): void {}

  /**
   * The game's own drawing over everything, its screens too (a pointer of its own, as old games drew theirs), in
   * the engine's coordinates. Does nothing; override it.
   * @param context
   */
  drawTop (context: CanvasRenderingContext2D): void {}

  // Event Handlers
  _panZoom (e: WheelEvent): void {
    if (e.shiftKey && this.enableZoom) {
      var scale = this.scale + e.deltaY / 100
      if (this.minScale) scale = Math.max(scale, this.minScale)
      if (this.maxScale) scale = Math.min(scale, this.maxScale)
      // Without a minScale, a turn that would take the scale to nothing or below is not followed
      if (scale > 0) this.scale = scale

      // Update Width/Height
      var ow = this.width; var oh = this.height
      this._sizeView()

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
  _wheel (e: WheelEvent): void {
    if (!this.hasListeners('wheel')) return
    e.preventDefault()
    this.emit('wheel', e)
  }

  /** Keep the viewport offset within its limits: both are in game pixels, so the scale has no part in it. */
  _enforceScrollLimits (): void {
    if (this.minX !== undefined) this.x = Math.max(this.minX, this.x)
    if (this.minY !== undefined) this.y = Math.max(this.minY, this.y)
    if (this.maxX !== undefined) this.x = Math.min(this.maxX, this.x)
    if (this.maxY !== undefined) this.y = Math.min(this.maxY, this.y)
  }

  _move (e: MouseEvent): void {
    this._setMouseCoords(e)

    // The top visible screen sees the pointer move (a pressed button dragged), then the game
    var screen = this.topScreen
    if (screen && screen.mouseMove) screen.mouseMove(this.mouseX, this.mouseY)
    this.emit('mousemove', e)

    // Prevent DOM Stuff
    e.preventDefault()
    e.stopPropagation()
  }

  /**
   * Where a mouse event is in the game's coordinates: from page coordinates to the canvas's own, allowing for where the
   * canvas is on the page and any CSS scaling of it, then through `scale` and the viewport offset. The event's own
   * place, for a handler that runs after later events have moved the pointer (`mouseX` is then the latest).
   * @param e
   * @returns
   */
  pointAt (e: Place): { x: number, y: number } {
    var px = e.x
    var py = e.y
    if (e.clientX !== undefined && e.clientY !== undefined && this.element && this.element.getBoundingClientRect) {
      var rect = this.element.getBoundingClientRect()
      px = (e.clientX - rect.left) * this.element.width / this.pixelRatio / rect.width
      py = (e.clientY - rect.top) * this.element.height / this.pixelRatio / rect.height
    }
    const [x, y] = this.toLocal(px, py)
    return { x, y }
  }

  /** A point of the canvas, in the page's pixels, in the game's coordinates: the viewport offset is in game pixels. */
  toLocal (x: number, y: number): [number, number] {
    return [(x / this.scale) - this.x, (y / this.scale) - this.y]
  }

  _setMouseCoords (e: Place): void {
    var p = this.pointAt(e)
    this.mouseX = p.x
    this.mouseY = p.y
  }

  _drawHUD (context: CanvasRenderingContext2D): void {
    context.save()
    context.scale(this.pixelRatio, this.pixelRatio)
    context.font = '14px Arial'
    context.fillStyle = 'white'
    context.fillText(
      'Screen (X: ' + Math.round(this.x) +
      ' Y: ' + Math.round(this.y) +
      ' W: ' + Math.round(this.width) +
      ' H: ' + Math.round(this.height) + ')' +
      ' Zoom: ' + Math.round(this.scale * 100) + '%' +
      ' Mouse (X: ' + Math.round(this.mouseX) + ' Y: ' + Math.round(this.mouseY) + ')' +
      ' Limits Min: (X: ' + Math.round(this.minX ?? NaN) + ', Y: ' + Math.round(this.minY ?? NaN) + ')' +
      ' Limit Max: (X: ' + Math.round(this.maxX ?? NaN) + ', Y: ' + Math.round(this.maxY ?? NaN) + ')'
      , 10, 20)
    context.restore()
  }
}

/** Where a mouse event happened: a MouseEvent, or anything with its coordinates. */
export interface Place {
  x: number
  y: number
  clientX?: number
  clientY?: number
}

/**
 * A mode: one state of the game, such as a title screen or play (see {@link GameEngine#setMode}). Every method is
 * optional.
 */
export interface Mode {
  enter? (previous: Mode | null): void
  exit? (): void
  update? (dt: number): void
  beforeDraw? (dt: number): void
  draw? (context: CanvasRenderingContext2D): void
}

/** A timer from {@link GameEngine#after} or {@link GameEngine#every}. */
export interface Timer {
  /** The game time it is due at, in seconds */
  at: number
  fn: () => void
  cancelled: boolean
  cancel (): void
}

/** How far the loading of the assets and audio is: the files loaded, of how many. */
export interface LoadProgress {
  loaded: number
  total: number
}

/** The engine's events, each a `CustomEvent` with the engine as its target. */
export interface GameEngineEventMap {
  loading: CustomEvent<LoadProgress>
  running: CustomEvent<undefined>
  paused: CustomEvent<undefined>
  resumed: CustomEvent<undefined>
  resize: CustomEvent<undefined>
  audiounlocked: CustomEvent<undefined>
  mousedown: CustomEvent<PointerEvent>
  mouseup: CustomEvent<PointerEvent>
  mousemove: CustomEvent<PointerEvent>
  wheel: CustomEvent<WheelEvent>
}

interface GameEngine {
  addEventListener<K extends keyof GameEngineEventMap> (type: K, listener: (this: GameEngine, event: GameEngineEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void
  addEventListener (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void
  removeEventListener<K extends keyof GameEngineEventMap> (type: K, listener: (this: GameEngine, event: GameEngineEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void
  removeEventListener (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void
}

/** The options of a {@link GameEngine}. */
export interface GameEngineOptions {
  targetId?: string
  fullscreen?: boolean
  showHUD?: boolean
  x?: number
  y?: number
  scale?: number
  maxScale?: number
  minScale?: number
  block?: Size | null
  onError?: ((error: unknown) => void) | null
  minX?: number
  minY?: number
  maxX?: number
  maxY?: number
  globalAlpha?: number
  enableScroll?: boolean
  enableZoom?: boolean
  stepRate?: number
  pixelated?: boolean
  hiDPI?: boolean
  pauseWhenHidden?: boolean
  keys?: InputOptions['bindings']
  startScreen?: boolean | StartScreenOptions | null
  assembly?: Assembly | null
  audioContext?: AudioContext | null
}

export default GameEngine
