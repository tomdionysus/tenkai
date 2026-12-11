import type { LoadOptions } from './types.ts'

/**
 *  Audio is the base class for game audio, loaded into a HTML5 'audio' tag.
 */
class Audio {
  declare src?: string
  declare type?: string
  /** The start offset in ms. */
  declare startTime?: number
  /** The end offset in ms. */
  declare endTime?: number
  declare loop: boolean
  /** The audio element, made by [load()]{@link Audio#load}. */
  declare element: HTMLAudioElement
  /** The length in ms, once the metadata has loaded. */
  declare duration?: number
  declare _fadeTimeout?: ReturnType<typeof setTimeout>
  declare _holding: boolean
  /** While held: whether it plays once released. */
  declare _playOnRelease: boolean

  /**
   * Create a new Audio with the specified options.
   * @param options The options object for the Asset - see below
   * @example
import { Asset } from 'tenkai'

var asset = new Asset({
  src: 'music/maintitle.mp3',   // Source file
  type: 'audio/mpeg',           // MIME type of the asset file
  startTime: 0,                 // Start offset in ms (optional)
  endTime: 1040,                // End offset in ms (optional)
  loop: true                    // Loop the audio continuously (optional, default false)
})
   */
  constructor (options: AudioOptions = {}) {
    this.src = options.src
    this.type = options.type

    this.startTime = options.startTime
    this.endTime = options.endTime
    this.loop = !!options.loop
    this._holding = false
    this._playOnRelease = false
  }

  /**
   * Load the sound from its src.
   * @param options
   * @param options.signal Cancels the loading when it aborts (optional)
   * @returns The audio, once the browser can play it through; rejected with 'Audio failed to load: <src>', or
   *   with the signal's reason
   * @example
const theme = await new Audio({ src: 'music/maintitle.mp3', type: 'audio/mpeg' }).load()
theme.play()
   */
  load ({ signal }: LoadOptions = {}): Promise<this> {
    return new Promise((resolve, reject) => {
      signal?.throwIfAborted()
      const element = this.element = document.createElement('audio')
      const source = document.createElement('source')
      const finish = () => {
        element.oncanplaythrough = null
        source.onerror = null
        signal?.removeEventListener('abort', abort)
      }
      const abort = () => {
        finish()
        // An element told to load again with no source stops fetching the one it had
        source.remove()
        element.load()
        reject(signal?.reason)
      }
      element.oncanplaythrough = () => {
        finish()
        resolve(this)
      }
      element.onloadedmetadata = this._onloadedmetadata.bind(this)
      element.ontimeupdate = this._ontimeupdate.bind(this)
      // Load errors are reported on the source element, not the audio element
      source.onerror = () => {
        finish()
        reject(new Error('Audio failed to load: ' + this.src))
      }
      signal?.addEventListener('abort', abort)
      source.src = this.src || ''
      source.type = this.type || ''
      element.appendChild(source)
      // Ask for the whole file: with the browser's default (often 'metadata') canplaythrough may never fire
      element.preload = 'auto'
      if (element.load) element.load()
    })
  }

  /**
   * Play the audio from the current position. While it is [held]{@link Audio#hold}, it plays once released.
   */
  play (): void {
    if (this._holding) {
      this._playOnRelease = true
      return
    }
    var playing = this.element.play()
    // Browsers reject the play() promise if pause() or a new source interrupts it. That is expected when
    // switching tracks, so only other failures are reported.
    if (playing && playing.catch) playing.catch((err: Error) => { if (err.name !== 'AbortError') console.error('Audio play failed', err) })
  }

  /**
   * Play the audio from the start time index to the end time index and optionally loop.
   * @param start The start offset in ms (optional)
   * @param end The end offset in ms (optional)
   * @param loop Loop the audio (optional)
   */
  playRange (start: number | null = null, end: number | null = null, loop: boolean | null = null): void {
    if (start) this.startTime = start
    if (end) this.endTime = end
    if (loop) this.loop = loop
    this.play()
  }

  /**
   * Pause the audio at the current position.
   */
  pause (): void {
    this._playOnRelease = false
    this.element.pause()
  }

  /**
   * Keep the audio silent, whatever it is told, until [release()]{@link Audio#release}. The {@link GameEngine} holds its
   * own while the page is hidden.
   */
  hold (): void {
    if (this._holding) return
    this._holding = true
    this._playOnRelease = !!this.element && !this.element.paused
    if (this._playOnRelease) this.element.pause()
  }

  /**
   * End a [hold()]{@link Audio#hold}: the audio goes on from where it was, if it was playing or was told to since, and
   * has not been paused or stopped.
   */
  release (): void {
    const play = this._playOnRelease
    this._holding = this._playOnRelease = false
    if (play) this.play()
  }

  /**
   * Stop the audio and reset it to the beginning
   */
  stop (): void {
    this._playOnRelease = false
    this.element.pause()
    // The element reads the string as 0
    this.element.currentTime = 0
  }

  /**
   * Fade out the audio over the given duration then call the optional callback
   * @param duration Fade duration in ms
   * @param callback The callback function to invoke when the fade has completed
   */
  fadeOut (duration = 1000, callback?: AudioCallback): void {
    this._fade(0, duration, () => {
      this.pause()
      if (callback) callback(null, this)
    })
  }

  /**
   * Fade in the audio over the given duration then call the optional callback
   * @param duration Fade duration in ms
   * @param callback The callback function to invoke when the fade has completed
   */
  fadeIn (duration = 1000, callback?: AudioCallback): void {
    this.element.volume = 0
    this.play()
    this._fade(1, duration, () => {
      if (callback) callback(null, this)
    })
  }

  _fade (toValue: number, duration: number, callback?: () => void): void {
    if (this._fadeTimeout) clearTimeout(this._fadeTimeout)

    var dv = (toValue - this.element.volume) / (duration / 10)
    var x = (): void => {
      var p = this.element.volume + dv
      if ((dv < 0 && p <= toValue) || (dv > 0 && p >= toValue)) {
        this.element.volume = toValue
        delete this._fadeTimeout
        if (callback) return callback()
      } else {
        this.element.volume = p
        this._fadeTimeout = setTimeout(x, 10)
      }
    }
    x()
  }

  _onloadedmetadata (): void {
    this.duration = this.element.duration * 1000
    if (!this.endTime) this.endTime = this.duration
    this.element.playbackRate = 1
    this.element.currentTime = (this.startTime || 0) / 1000
  }

  _ontimeupdate (): void {
    if (this.endTime !== undefined && this.element.currentTime * 1000 >= this.endTime) {
      if (this.loop) {
        this.element.currentTime = (this.startTime || 0) / 1000
      } else {
        this.element.pause()
      }
    }
  }
}

/** The options of an {@link Audio}. */
export interface AudioOptions {
  /** Source file */
  src?: string
  /** MIME type of the file */
  type?: string
  /** Start offset in ms */
  startTime?: number
  /** End offset in ms */
  endTime?: number
  /** Loop the audio continuously (default false) */
  loop?: boolean
}

/** Called when an {@link Audio} has finished a fade. */
export type AudioCallback = (err?: Error | null, audio?: Audio) => void

export default Audio
