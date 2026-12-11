import Entity from './Entity.ts'
import type { EntityOptions } from './Entity.ts'

/**
 * Video is an {@link Entity} that plays a movie, drawing its current frame at the Entity's position like
 * any other Entity in a Scene. It can play a range of the movie, loop it, or play it backwards.
 *
 * @extends Entity
 * @example
const video = new Video({ src: 'movies/door.mp4', x: 216, y: 78 })
scene.addEntity('door', video)
video.play().then(() => scene.removeEntity('door'))
 */
class Video extends Entity {
  declare src: string
  declare start: number
  declare end: number | null
  declare reverse: boolean
  declare ended: boolean
  declare element: HTMLVideoElement
  /** Resolves when the movie (or its range) ends or is stopped; Entity's flag of a finished clip is not used. */
  /** The promise that play() returns: settled when the movie ends, is stopped, or cannot play. */
  declare finished: Promise<void>
  declare _resolve: () => void
  /** When reverse playback last stepped, from Date.now(); set by play(). */
  declare _lastStep: number
  /**
   * Create a new Video.
   * @param options The options for the Video, as well as those of {@link Entity}:
   * @property src The movie's URL
   * @property loop Loop the movie, or its range (optional)
   * @property start Start time in seconds (optional, default 0). Infinity means the end.
   * @property end End time in seconds (optional, default the end of the movie)
   * @property reverse Play backwards from start to end (optional)
   * @property muted Mute the movie's sound (optional)
   * @property element Use this video element instead of creating one (optional)
   */
  constructor (options: VideoOptions) {
    super(options)
    this.src = options.src
    this.loop = !!options.loop
    this.start = options.start || 0
    this.end = options.end == null ? null : options.end
    this.reverse = !!options.reverse
    this.ended = false

    this.element = options.element || document.createElement('video')
    this.element.src = this.src
    this.element.muted = !!options.muted
    this.element.playsInline = true
    this.element.preload = 'auto'
    this.element.loop = this.loop && this.end == null && !this.reverse

    this.finished = new Promise<void>((resolve) => { this._resolve = resolve })
    this.element.onended = () => this.finish()
    this.element.onerror = () => this.finish()
  }

  /**
   * Start playing.
   * @returns Resolves when the movie (or its range) ends or is stopped. A looping movie only
   * resolves when stopped.
   */
  play (): Promise<void> {
    if (this.start === Infinity) {
      this.element.onloadedmetadata = () => { this.element.currentTime = this.element.duration }
    } else if (this.start) {
      this.element.currentTime = this.start
    }
    if (this.reverse) {
      // Browsers cannot play backwards, so the time is stepped back on each frame instead
      this._lastStep = Date.now()
      return this.finished
    }
    var playing = this.element.play()
    if (playing && playing.catch) playing.catch(() => this.finish())
    return this.finished
  }

  /** Stop early. Anything waiting for the movie carries on. */
  stop (): void {
    if (this.element.pause) this.element.pause()
    this.finish()
  }

  finish (): void {
    if (this.ended) return
    this.ended = true
    this._resolve()
  }

  /** Whether the movie is still playing (looping movies count until stopped). */
  get playing (): boolean { return !this.ended }

  /** The current time in seconds. */
  get currentTime (): number { return this.element.currentTime }

  /** Whether a frame is available to draw. */
  get ready (): boolean { return this.element.readyState >= 2 }

  /** The size of the movie's frames once known. */
  get videoWidth (): number { return this.element.videoWidth }
  get videoHeight (): number { return this.element.videoHeight }

  /**
   * Keep the movie within its range and step reverse playback. Called before each draw.
   */
  update (): void {
    if (this.ended) return
    var el = this.element
    if (this.reverse) {
      if (!this.ready) return
      var now = Date.now()
      var t = el.currentTime - (now - this._lastStep) / 1000
      this._lastStep = now
      var stop = this.end || 0
      if (t <= stop) {
        el.currentTime = stop
        this.finish()
      } else {
        el.currentTime = t
      }
      return
    }
    if (this.end != null && el.currentTime >= this.end) {
      if (this.loop) {
        el.currentTime = this.start === Infinity ? 0 : this.start
      } else {
        el.pause()
        this.finish()
      }
    }
  }

  /** Whether a point, from the anchor, is on the movie: within its frame, once there is one to draw. */
  contains (x: number, y: number): boolean {
    const [ax, ay] = this.origin
    return this.ready && x + ax >= 0 && x + ax < this.videoWidth && y + ay >= 0 && y + ay < this.videoHeight
  }

  /**
   * Draw the current frame into the given context.
   * @param context The context in which to draw
   */
  draw (context: CanvasRenderingContext2D): void {
    if (!this.visible) return
    this.update()
    if (!this.ready) return
    context.save()
    this.applyTransform(context)
    var [ax, ay] = this.origin
    context.drawImage(this.element, 0 - ax, 0 - ay, this.element.videoWidth, this.element.videoHeight)
    context.restore()
  }
}

/** The options of a {@link Video}, as well as those of {@link Entity}. */
export interface VideoOptions extends EntityOptions {
  src: string
  loop?: boolean
  start?: number
  end?: number | null
  reverse?: boolean
  muted?: boolean
  element?: HTMLVideoElement
}

export default Video
