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
  declare _callonloaded?: AudioCallback | null
  declare _fadeTimeout?: ReturnType<typeof setTimeout>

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

    this._callonloaded = null
  }

  /**
	* Load the Audio asynchronously from its src and optionally trigger the supplied callback when available.
	* @param callback The callback function to invoke when the asset has been loaded
	* @example
audio.load((err, au) => {
  console.log("Audio "+au.name+" Loaded")
})
	*/
  load (callback?: AudioCallback | null): void {
    this.element = document.createElement('audio')
    this._callonloaded = callback
    this.element.oncanplaythrough = this._oncanplaythrough.bind(this)
    this.element.onloadedmetadata = this._onloadedmetadata.bind(this)
    this.element.ontimeupdate = this._ontimeupdate.bind(this)
    var source = document.createElement('source')
    // Load errors are reported on the source element, not the audio element
    source.onerror = () => {
      if (!this._callonloaded) return
      var x = this._callonloaded
      this._callonloaded = null
      x(new Error('Audio failed to load: ' + this.src), this)
    }
    source.src = this.src || ''
    source.type = this.type || ''
    this.element.appendChild(source)
    // Ask for the whole file: with the browser's default (often 'metadata') canplaythrough may never fire
    this.element.preload = 'auto'
    if (this.element.load) this.element.load()
  }

  /**
	* Play the audio from the current position.
	*/
  play (): void {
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
    this.element.pause()
  }

  /**
	* Stop the audio and reset it to the beginning
	*/
  stop (): void {
    this.element.oncanplaythrough = null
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

  _oncanplaythrough (): void {
    if (this._callonloaded) {
      var x = this._callonloaded
      this._callonloaded = null
      x()
    }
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

/** Called when an {@link Audio} has loaded or failed to, or has finished a fade. */
export type AudioCallback = (err?: Error | null, audio?: Audio) => void

export default Audio
