/**
 * Pointer is the mouse, a pen or fingers on an element, told apart into what they mean: a click, a double click, a
 * drag, a zoom. A press that moves no further than a few pixels is a click; further, it is a drag from where it was
 * pressed. The wheel, a trackpad's scroll and pinch, and two fingers on a screen all zoom, as a factor towards a
 * point, so a trackpad's many small turns come to the same as a wheel's few large ones.
 *
 * Places are in CSS pixels from the element's top left. The element no longer scrolls or zooms the page, nor opens
 * its menu. A double click is a click first: the first is told at once, not held back to see if a second follows.
 *
 * @example
const pointer = new Pointer({
  element: canvas,
  dragStart: (e) => { if (e.button === 0) camera.grab(e.x, e.y) },
  drag: (e) => e.button === 0 ? camera.drag(e.x, e.y) : camera.turn(-e.dx * 0.005, e.dy * 0.005),
  dragEnd: () => camera.drop(),
  zoom: (e) => camera.zoom(e.factor, e.x, e.y),
  click: (e) => select(camera.ray(e.x, e.y)),
  doubleClick: (e) => open(camera.ray(e.x, e.y))
})
 */
class Pointer {
  declare element: HTMLElement
  declare handlers: PointerHandlers
  declare slop: number
  declare doubleClickTime: number
  declare wheelRate: number
  /** The pointers pressed, by their id. */
  declare _down: Map<number, Press>
  declare _dragging: boolean
  /** Whether a second finger came down since the first: what is left of the press is no click. */
  declare _several: boolean
  declare _button: number
  declare _last: { x: number, y: number, spread: number }
  declare _clicked: { x: number, y: number, time: number, button: number } | null
  declare _listeners: [string, EventListener][]

  /**
   * @param options The handlers (see {@link PointerHandlers}), and:
   * @param options.element What is pressed
   * @param options.slop How many pixels a press may move and still be a click (default 4; a finger has three times it)
   * @param options.doubleClickTime How many milliseconds after a click another makes it double (default 400)
   * @param options.wheelRate How much of a zoom a pixel of the wheel is (default 0.0015: a usual wheel's notch
   *   is about a sixth)
   */
  constructor (options: PointerOptions) {
    this.element = options.element
    this.handlers = options
    this.slop = options.slop ?? 4
    this.doubleClickTime = options.doubleClickTime ?? 400
    this.wheelRate = options.wheelRate ?? 0.0015
    this._down = new Map()
    this._dragging = false
    this._several = false
    this._button = 0
    this._last = { x: 0, y: 0, spread: 0 }
    this._clicked = null
    this._listeners = []
    this.attach()
  }

  /** Whether a drag is on. */
  get dragging (): boolean {
    return this._dragging
  }

  /** Listens to the element: the constructor does. */
  attach (): void {
    this.detach()
    this.element.style.touchAction = 'none'
    this._on<PointerEvent>('pointerdown', (e) => this._press(e))
    this._on<PointerEvent>('pointermove', (e) => this._move(e))
    this._on<PointerEvent>('pointerup', (e) => this._release(e, true))
    this._on<PointerEvent>('pointercancel', (e) => this._release(e, false))
    this._on<WheelEvent>('wheel', (e) => this._wheel(e))
    this._on<MouseEvent>('contextmenu', (e) => e.preventDefault())
  }

  /** Stops listening; a drag that is on ends. */
  detach (): void {
    for (const [type, listener] of this._listeners) this.element.removeEventListener(type, listener)
    this._listeners = []
    this._down.clear()
    this._endDrag()
  }

  _on<E extends Event> (type: string, fn: (e: E) => void): void {
    const listener = fn as EventListener
    // The wheel's listener must be able to keep the page from scrolling
    this.element.addEventListener(type, listener, { passive: false })
    this._listeners.push([type, listener])
  }

  _press (e: PointerEvent): void {
    // Another button of a mouse already pressed comes as a move, so each press here is another pointer
    if (!this._down.size) {
      this._button = e.button
      this._several = false
    }
    this.element.setPointerCapture(e.pointerId)
    const at = this._place(e)
    this._down.set(e.pointerId, { x: at.x, y: at.y, fromX: at.x, fromY: at.y })
    if (this._down.size > 1) {
      this._several = true
      this._startDrag()
    }
  }

  _move (e: PointerEvent): void {
    const at = this._place(e)
    const press = this._down.get(e.pointerId)
    if (!press) {
      if (!this._down.size) this.handlers.move?.(at)
      return
    }
    press.x = at.x
    press.y = at.y
    if (!this._dragging) {
      if (Math.hypot(at.x - press.fromX, at.y - press.fromY) <= this._slop(e)) return
      this._startDrag(press.fromX, press.fromY)
    }
    const { x, y, spread } = this._middle()
    const last = this._last
    this._last = { x, y, spread }
    this.handlers.drag?.({ x, y, dx: x - last.x, dy: y - last.y, button: this._button })
    if (spread && last.spread && spread !== last.spread) this.handlers.zoom?.({ x, y, factor: last.spread / spread })
  }

  _release (e: PointerEvent, meant: boolean): void {
    const press = this._down.get(e.pointerId)
    if (!press) return
    this._down.delete(e.pointerId)
    if (this._down.size) {
      this._startDrag()
      return
    }
    if (this._dragging) this._endDrag()
    else if (meant && !this._several) this._click(press, e)
  }

  _click (press: Press, e: PointerEvent): void {
    const { fromX: x, fromY: y } = press
    const button = this._button
    const first = this._clicked
    const again = first && first.button === button && e.timeStamp - first.time <= this.doubleClickTime &&
      Math.hypot(x - first.x, y - first.y) <= this._slop(e) * 2
    this._clicked = again ? null : { x, y, time: e.timeStamp, button }
    if (again) this.handlers.doubleClick?.({ x, y, button })
    else this.handlers.click?.({ x, y, button })
  }

  /** A drag begins, or goes on from elsewhere as a finger joins or leaves it. */
  _startDrag (x?: number, y?: number): void {
    const middle = this._middle()
    this._last = { x: x ?? middle.x, y: y ?? middle.y, spread: middle.spread }
    this._dragging = true
    this._clicked = null
    this.handlers.dragStart?.({ x: this._last.x, y: this._last.y, button: this._button })
  }

  _endDrag (): void {
    if (!this._dragging) return
    this._dragging = false
    this.handlers.dragEnd?.({ x: this._last.x, y: this._last.y, button: this._button })
  }

  _wheel (e: WheelEvent): void {
    e.preventDefault()
    let pixels = e.deltaY
    switch (e.deltaMode) {
      case 1: pixels *= 33; break    // lines
      case 2: pixels *= 400; break   // pages
    }
    // A trackpad's pinch comes as a wheel with Ctrl, in far smaller turns
    if (e.ctrlKey) pixels *= 6
    pixels = Math.max(-240, Math.min(240, pixels))
    if (pixels) this.handlers.zoom?.({ ...this._place(e), factor: Math.exp(pixels * this.wheelRate) })
  }

  _slop (e: PointerEvent): number {
    return e.pointerType === 'touch' ? this.slop * 3 : this.slop
  }

  _place (e: MouseEvent): PointerPlace {
    const box = this.element.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  /** The middle of the pointers pressed, and how far apart the first two are (0 for one). */
  _middle (): { x: number, y: number, spread: number } {
    const [a, b] = this._down.values()
    if (!b) return { x: a.x, y: a.y, spread: 0 }
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) }
  }
}

interface Press {
  x: number
  y: number
  fromX: number
  fromY: number
}

/** A place on a {@link Pointer}'s element, in CSS pixels from its top left. */
export interface PointerPlace {
  x: number
  y: number
}

/** A press: its place and its button (0 the main one or a finger, 1 the middle, 2 the right). */
export interface PointerPress extends PointerPlace {
  button: number
}

/** A drag's move, and how far it is from the last. */
export interface PointerDrag extends PointerPress {
  dx: number
  dy: number
}

/** A zoom towards a place: what a distance is to be multiplied by, less than 1 being nearer. */
export interface PointerZoom extends PointerPlace {
  factor: number
}

/** What a {@link Pointer} calls, each optional. */
export interface PointerHandlers {
  /** It moved with nothing pressed. */
  move?: (e: PointerPlace) => void
  click?: (e: PointerPress) => void
  /** A second click soon after one at the same place, in place of a `click`. */
  doubleClick?: (e: PointerPress) => void
  /** A drag begins, at the place pressed. It is called again in the same drag as a finger joins or leaves. */
  dragStart?: (e: PointerPress) => void
  drag?: (e: PointerDrag) => void
  dragEnd?: (e: PointerPress) => void
  zoom?: (e: PointerZoom) => void
}

/** The options of a {@link Pointer}. */
export interface PointerOptions extends PointerHandlers {
  element: HTMLElement
  slop?: number
  doubleClickTime?: number
  wheelRate?: number
}

export default Pointer
