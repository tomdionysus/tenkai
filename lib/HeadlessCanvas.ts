/** A blank image as the headless context answers it: the size asked, every byte 0. */
export interface BlankImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

/**
 * The 2D context of a {@link HeadlessCanvas}: it keeps what is set on it, answers the calls below, and answers
 * every other name with a function that does nothing.
 */
export interface HeadlessContext {
  canvas: HeadlessCanvas
  createImageData (width: number, height: number): BlankImage
  getImageData (x: number, y: number, width: number, height: number): BlankImage
  measureText (): { width: number }
  [name: string]: unknown
}

/** A listener kept by a {@link HeadlessCanvas}, called by hand with the fields of a pointer or wheel event the check sends. */
export type HeadlessListener = (event: Partial<PointerEvent & WheelEvent>) => void

/**
 * A canvas that draws nothing, for running a game where there is no page (a check in Node): its 2D context takes
 * every call and does nothing, answers `createImageData` and `getImageData` with blank images of the size asked,
 * and `measureText` with a width of 0. Its `addEventListener` keeps the listeners in `listeners`, so a check given
 * it as the engine's element ({@link GameEngine#attach}) can send the mouse by calling them.
 *
 * `HeadlessCanvas.install()` makes `document.createElement` answer these, for the classes that make their own
 * canvas when not given a `createCanvas` (an {@link IndexedScene}, {@link IndexedSurface#toCanvas}); it does
 * nothing where a real `document` exists.
 *
 * Where a DOM type is asked for, [asCanvas()]{@link HeadlessCanvas#asCanvas} gives the canvas as an
 * `HTMLCanvasElement` and [context2D()]{@link HeadlessCanvas#context2D} its context as a
 * `CanvasRenderingContext2D`; [HeadlessCanvas.createCanvas()]{@link HeadlessCanvas.createCanvas} makes one as an
 * `HTMLCanvasElement`, for a `createCanvas` option.
 *
 * @example
HeadlessCanvas.install()
const canvas = new HeadlessCanvas(320, 200)
game.attach(canvas.asCanvas())
game.step(1 / 50)
game.draw(canvas.context2D())
canvas.listeners.pointerdown({ x: 40, y: 60, button: 0 })
 */
class HeadlessCanvas {
  declare width: number
  declare height: number
  declare style: Record<string, string>
  declare listeners: Record<string, HeadlessListener>
  declare context: HeadlessContext

  /**
   * @param width
   * @param height
   */
  constructor (width = 300, height = 150) {
    this.width = width
    this.height = height
    this.style = {}
    this.listeners = {}
    var blank = (w: number, h: number): BlankImage => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
    const target: Record<PropertyKey, unknown> = { canvas: this }
    this.context = new Proxy(target, {
      get (target, name) {
        if (name in target) return target[name]
        switch (name) {
          case 'createImageData': return (w: number, h: number) => blank(w, h)
          case 'getImageData': return (x: number, y: number, w: number, h: number) => blank(w, h)
          case 'measureText': return () => ({ width: 0 })
          default: return () => {}
        }
      },
      set (target, name, value) {
        target[name] = value
        return true
      }
    }) as unknown as HeadlessContext
  }

  /**
   * The context, which does nothing.
   * @param type The kind of context, ignored: there is only the one
   */
  getContext (type?: string): HeadlessContext {
    return this.context
  }

  addEventListener (name: string, fn: HeadlessListener): void {
    this.listeners[name] = fn
  }

  removeEventListener (name: string): void {
    delete this.listeners[name]
  }

  /**
   * This canvas typed as a DOM canvas, to give where an `HTMLCanvasElement` is asked for (such as
   * {@link GameEngine#attach}). It is the same object: only the members a headless run reaches are there.
   */
  asCanvas (): HTMLCanvasElement {
    return this as unknown as HTMLCanvasElement
  }

  /**
   * The context typed as a DOM 2D context, to give where a `CanvasRenderingContext2D` is asked for (such as
   * {@link GameEngine#draw}). It is the same object as [getContext()]{@link HeadlessCanvas#getContext} returns.
   */
  context2D (): CanvasRenderingContext2D {
    return this.context as unknown as CanvasRenderingContext2D
  }

  /**
   * A new headless canvas typed as a DOM canvas, for a `createCanvas` option.
   * @param width (optional, default 300)
   * @param height (optional, default 150)
   */
  static createCanvas (width?: number, height?: number): HTMLCanvasElement {
    return new HeadlessCanvas(width, height).asCanvas()
  }

  /** Where there is no page, `document.createElement` made to answer headless canvases. */
  static install (): void {
    if (typeof globalThis.document !== 'undefined') return
    const global = globalThis as unknown as { document: { createElement: () => HeadlessCanvas } }
    global.document = { createElement: () => new HeadlessCanvas() }
  }
}

export default HeadlessCanvas
