/**
 * A sound started by [SoundManager.play()]{@link SoundManager#play}: one or more layers playing together.
 */
class SoundHandle {
  declare manager: SoundManager
  declare layers: SoundLayer[]
  /** Resolved when it stops playing. */
  declare ended: Promise<void>
  declare _output: GainNode
  declare _buffers: Array<AudioBuffer | null> | null
  declare _nodes: AudioBufferSourceNode[]
  declare _stopped: boolean
  declare _rate: number
  declare _resolveEnded: () => void
  /** Where a duration ends the sound, in the file's seconds. */
  declare _end?: number
  /** Where to start once loaded, when sought before then. */
  declare _seekTo?: number
  /** The audio clock's time the layers were started at. */
  declare _startedAt?: number
  /** Seconds into the sound it was started at; set with `_startedAt`. */
  declare _offset: number

  constructor (manager: SoundManager, layers: SoundLayer[], output: GainNode, ended: Promise<void>) {
    this.manager = manager
    this.layers = layers
    this.ended = ended
    this._output = output
    this._buffers = null
    this._nodes = []
    this._stopped = false
    this._rate = 1
  }

  /** True from the call that started it until every layer has ended or it is stopped. */
  get playing (): boolean { return !this._stopped }

  /** The sound's volume, 0 to 1. */
  get volume (): number { return this._output.gain.value }
  set volume (v: number) { this._output.gain.value = v }

  /** Seconds into the sound, by the audio clock (from where it was started or last sought); 0 before it starts. */
  get elapsed (): number {
    if (this._startedAt === undefined) return 0
    return this._offset + (this.manager.context.currentTime - this._startedAt) * this._rate
  }

  /** The playback rate (1 as recorded); a change applies at once to every layer playing. */
  get rate (): number { return this._rate }
  set rate (r: number) {
    this._rate = r
    for (var node of this._nodes) node.playbackRate.value = r
  }

  _start (offset: number): void {
    var context = this.manager.context
    var when = context.currentTime + 0.02
    this._startedAt = when
    this._offset = offset
    var nodes: AudioBufferSourceNode[] = []
    var starts: number[] = []
    this._buffers!.forEach((buffer, i) => {
      if (!buffer) return
      var layer = this.layers[i]
      var at = offset
      if (at >= buffer.duration) {
        if (!layer.loop) return
        // Past the end, a loop wraps round within its loop region
        var ls = layer.loopStart || 0
        var le = layer.loopEnd || buffer.duration
        at = le > ls ? ls + (at - ls) % (le - ls) : at % buffer.duration
      }
      // A duration ends a layer that does not loop at its end point
      if (!layer.loop && this._end !== undefined && at >= this._end) return
      starts.push(at)
      var node = context.createBufferSource()
      node.buffer = buffer
      node.playbackRate.value = this._rate
      node.loop = layer.loop
      if (layer.loop && layer.loopStart !== undefined) node.loopStart = layer.loopStart
      if (layer.loop && layer.loopEnd !== undefined) node.loopEnd = layer.loopEnd
      node.connect(this._output)
      node.onended = () => {
        if (this._nodes !== nodes) return
        nodes.splice(nodes.indexOf(node), 1)
        if (!nodes.length) this._finish()
      }
      nodes.push(node)
    })
    this._nodes = nodes
    nodes.forEach((node, i) => {
      if (!node.loop && this._end !== undefined) node.start(when, starts[i], this._end - starts[i])
      else node.start(when, starts[i])
    })
    if (!nodes.length) this._finish()
  }

  _finish (): void {
    if (this._stopped) return
    this._stopped = true
    this._nodes = []
    this._resolveEnded()
  }

  /**
   * Restart every layer at a time in seconds; looping layers wrap round, others past their end stay silent.
   * Before the sound has loaded, it starts there instead.
   * @param seconds
   */
  seek (seconds: number): void {
    if (this._stopped) return
    var old = this._nodes
    this._nodes = []
    for (var node of old) {
      try { node.stop() } catch (e) {}
    }
    if (this._buffers) this._start(seconds)
    else this._seekTo = seconds
  }

  /** Stop it. */
  stop (): void {
    var nodes = this._nodes
    this._nodes = []
    for (var node of nodes) {
      try { node.stop() } catch (e) {}
    }
    this._finish()
  }
}

/**
 * SoundManager plays sounds through the Web Audio API: one looping background sound, which cross-fades
 * when it changes, effects on top, streamed music, and a voice for spoken lines. Sounds are loaded by URL
 * and cached.
 *
 * Every sound goes through a **channel**: `music`, `effects`, `background` or `voice`, each with its own
 * volume under the overall one, so a player can turn the music down without losing the dialogue.
 *
 * [play()]{@link SoundManager#play} is the general method the others are built on. It returns a handle to
 * stop, seek or watch one sound, and it can start several clips together as layers of one sound, some
 * looping and some not, as games do with music written as separate instrument tracks.
 *
 * With `exclusiveEffects`, a new effect stops the previous one, as in many older adventure games that had
 * a single effect channel.
 *
 * Browsers only allow audio after a user gesture: call [resume()]{@link SoundManager#resume} from a click
 * or key handler.
 *
 * @example
const sounds = new SoundManager({ base: 'sounds/' })
sounds.playBackground('wind.wav', { volume: 0.5 })
sounds.playEffect('door.wav').then(() => console.log('door closed'))
// Music in layers that start together; the drums loop, the intro does not
const theme = sounds.play([{ src: 'intro.ogg' }, { src: 'drums.ogg', loop: true }], { channel: 'music' })
theme.seek(12.5)
sounds.playVoice('lines/hello.ogg')
if (sounds.voicePlaying) { ... }
 */
class SoundManager {
  /** The channels every sound goes through. */
  static readonly CHANNELS = ['music', 'effects', 'background', 'voice']

  static readonly SoundHandle = SoundHandle

  declare base: string
  declare exclusiveEffects: boolean
  declare context: AudioContext
  declare fade: number
  declare _createMusic: (src: string) => HTMLAudioElement
  declare _master: GainNode
  declare _channels: Record<string, GainNode>
  declare _voice: SoundHandle | null
  declare _volume: number
  declare _muted: boolean
  declare _buffers: Record<string, Promise<AudioBuffer | null>>
  declare _effects: Set<AudioBufferSourceNode>
  declare _background: Background | null
  declare _music: Music | null
  /** The context has stopped since it ran, and streamed music waits with it. */
  declare _holding: boolean
  /** Marks the latest effect, so an exclusive effect that loads after a newer one does not play. */
  declare _effectToken?: object | null
  declare _lastEffect?: Promise<void>

  /**
   * @param options
   * @param options.base Prefix for every URL (optional)
   * @param options.exclusiveEffects A new effect stops the previous one (optional, default false)
   * @param options.context The audio context to use (optional, created if not given)
   * @param options.createMusic Creates the media element for music (optional, for testing)
   */
  constructor (options: SoundManagerOptions = {}) {
    this.base = options.base || ''
    this.exclusiveEffects = !!options.exclusiveEffects
    var AudioContext = typeof window !== 'undefined' && (window.AudioContext || (window as WebkitWindow).webkitAudioContext)
    // Without Web Audio this throws, as there is no context to make
    this.context = options.context || new (AudioContext as typeof globalThis.AudioContext)()
    this._createMusic = options.createMusic || ((src: string) => new window.Audio(src))
    // Everything except music goes through one gain, for the overall volume and muting
    this._master = this.context.createGain()
    this._master.connect(this.context.destination)
    this._channels = {}
    for (var name of SoundManager.CHANNELS) {
      this._channels[name] = this.context.createGain()
      this._channels[name].connect(this._master)
    }
    this._voice = null
    this._volume = 1
    this._muted = false
    this._buffers = {}
    this._effects = new Set()
    this._background = null
    this._music = null
    this._holding = false
    this.fade = 0.15
    this.context.addEventListener('statechange', () => this._contextChanged())
  }

  // Streamed music plays outside the context, so it is stopped and started with it
  _contextChanged (): void {
    this._holding = this.context.state !== 'running'
    const music = this._music
    if (!music) return
    if (this._holding) {
      if (music.element.paused) return
      music.held = true
      music.element.pause()
    } else if (music.held) {
      music.held = false
      this._startMusic(music)
    }
  }

  /** Overall volume, 0 to 1, for effects, the background and music. */
  get volume (): number { return this._volume }
  set volume (v: number) {
    this._volume = v
    this._applyVolume()
  }

  /** Whether all sound is silenced. */
  get muted (): boolean { return this._muted }
  set muted (m: boolean) {
    this._muted = !!m
    this._applyVolume()
  }

  _applyVolume (): void {
    this._master.gain.value = this._muted ? 0 : this._volume
    if (this._music) this._music.element.volume = this._muted ? 0 : this._volume * this._channels.music.gain.value * this._music.volume
  }

  /**
   * A channel's volume, 0 to 1, under the overall volume.
   * @param name `music`, `effects`, `background` or `voice`
   */
  channelVolume (name: string): number {
    return this._channel(name).gain.value
  }

  /**
   * Set a channel's volume.
   * @param name `music`, `effects`, `background` or `voice`
   * @param volume 0 to 1
   */
  setChannelVolume (name: string, volume: number): void {
    this._channel(name).gain.value = volume
    // Streamed music plays outside Web Audio, so its element follows the channel
    if (name === 'music') this._applyVolume()
  }

  _channel (name: string): GainNode {
    var channel = this._channels[name]
    if (!channel) throw new Error('SoundManager: no such channel ' + name)
    return channel
  }

  /**
   * Play a sound and return a handle to it. `src` is one URL, or a list of layers that start together, each
   * a URL or `{ src, loop }`. The sound starts once all its layers have loaded; the handle works at once,
   * so it can be stopped before it starts.
   *
   * The handle has `playing` (true from the call until every layer has ended or it is stopped), `stop()`,
   * `seek(seconds)` (restart every layer at that time, wrapping looping layers round), `volume`, and
   * `ended`, a promise resolved when it stops playing.
   *
   * @param src URL relative to the base, or layers
   * @param options
   * @param options.channel (optional, default `effects`)
   * @param options.loop Loop every layer that does not say otherwise (optional, default false)
   * @param options.loopStart Where a looping layer's loop begins, in seconds: it plays from the start,
   *   then repeats from here (optional, default the start; a layer can give its own)
   * @param options.loopEnd Where the loop ends, in seconds (optional, default the end)
   * @param options.volume 0 to 1 (optional, default 1)
   * @param options.offset Start this many seconds in (optional, default 0)
   * @param options.duration Play only this many seconds from the offset, then end: one sound out of a file
   *   that holds many (an audio sprite) (optional, default to the end; not for looping layers)
   * @param options.rate Playback rate: 2 an octave up and twice as fast, 0.5 an octave down (optional,
   *   default 1), as an old sound chip plays a sample at another period
   * @param options.pan Where it is heard from, -1 (the left) to 1 (the right) (optional, default 0, the
   *   middle); see [positional()]{@link SoundManager.positional} for a sound at a place in the world
   * @returns The handle
   */
  play (src: string | Array<string | SoundLayerOptions>, options: SoundPlayOptions = {}): SoundHandle {
    var layers = (Array.isArray(src) ? src : [src]).map((l) => typeof l === 'string' ? { src: l } : l)
    var output = this.context.createGain()
    output.gain.value = options.volume == null ? 1 : options.volume
    var into: AudioNode = this._channel(options.channel || 'effects')
    if (options.pan && this.context.createStereoPanner) {
      var panner = this.context.createStereoPanner()
      panner.pan.value = Math.max(-1, Math.min(1, options.pan))
      panner.connect(into)
      into = panner
    }
    output.connect(into)
    var resolveEnded: (() => void) | undefined
    var handle = new SoundHandle(this, layers.map((l) => ({
      src: l.src,
      loop: l.loop === undefined ? !!options.loop : !!l.loop,
      loopStart: l.loopStart === undefined ? options.loopStart : l.loopStart,
      loopEnd: l.loopEnd === undefined ? options.loopEnd : l.loopEnd
    })), output, new Promise<void>((resolve) => { resolveEnded = resolve }))
    handle._resolveEnded = resolveEnded!
    handle._rate = options.rate || 1
    // Where a duration ends the sound, in the file's seconds
    if (options.duration !== undefined) handle._end = (options.offset || 0) + options.duration
    Promise.all(layers.map((l) => this.load(l.src))).then((buffers) => {
      if (handle._stopped) return
      handle._buffers = buffers
      handle._start(handle._seekTo === undefined ? (options.offset || 0) : handle._seekTo)
    })
    return handle
  }

  /**
   * How loud a sound at a place is to a listener, and from which side: the `volume` and `pan` to play it with.
   * The volume falls straight from 1 at the listener to 0 at `range` away; the pan is the sine of the angle
   * from where the listener faces, so a sound dead ahead or behind is in the middle and one to the side is all
   * on that side.
   * @param listener `{ x, y, ang }`: where the listener is and faces, `ang` in radians from the x axis
   *   toward the y axis
   * @param at `{ x, y }` where the sound is
   * @param options
   * @param options.range How far a sound is heard (default 1000, in the same units as the places)
   * @param options.mirror Swap the sides, for a world whose y axis points the other way from the
   *   screen's (default false: y down, angles turning clockwise, as on a screen)
   * @returns `{ volume, pan }`, the volume 0 to 1, the pan -1 to 1
   */
  static positional (listener: Listener, at: { x: number, y: number }, options: PositionalOptions = {}): Positional {
    var range = options.range || 1000
    var dx = at.x - listener.x
    var dy = at.y - listener.y
    var distance = Math.sqrt(dx * dx + dy * dy)
    var volume = Math.max(0, 1 - distance / range)
    var pan = distance ? Math.sin(Math.atan2(dy, dx) - (listener.ang || 0)) : 0
    if (options.mirror) pan = -pan
    return { volume, pan: Math.max(-1, Math.min(1, pan)) }
  }

  /**
   * Speak a line on the voice channel. Only one line plays at a time: a new one stops the last.
   * @param src URL relative to the base
   * @param options As for [play()]{@link SoundManager#play} (optional)
   * @returns The line's handle
   */
  playVoice (src: string | Array<string | SoundLayerOptions>, options: SoundPlayOptions = {}): SoundHandle {
    this.stopVoice()
    this._voice = this.play(src, Object.assign({}, options, { channel: 'voice' }))
    return this._voice
  }

  /** Stop the line being spoken. */
  stopVoice (): void {
    if (this._voice) this._voice.stop()
    this._voice = null
  }

  /** Whether a line is being spoken, counting from when it was asked for, while it loads. */
  get voicePlaying (): boolean { return !!(this._voice && this._voice.playing) }

  /** Resume audio after a user gesture. */
  resume (): void {
    if (this.context.state === 'suspended') this.context.resume()
  }

  /**
   * Load and decode a sound.
   * @param src URL relative to the base
   * @returns null if it could not be loaded
   */
  load (src: string): Promise<AudioBuffer | null> {
    if (!this._buffers[src]) {
      this._buffers[src] = fetch(this.base + src)
        .then((r) => r.ok ? r.arrayBuffer() : Promise.reject(new Error('Sound not found: ' + src)))
        .then((data) => this.context.decodeAudioData(data))
        .catch(() => null)
    }
    return this._buffers[src]
  }

  /**
   * Load several sounds ahead of playing them.
   * @param srcs URLs relative to the base
   * @returns Resolves when all have loaded or failed
   */
  preload (srcs: string[]): Promise<Array<AudioBuffer | null>> {
    return Promise.all(srcs.map((src) => this.load(src)))
  }

  /**
   * Play music, streamed from a media element rather than decoded into memory, so long tracks start at
   * once and cost little. Any music already playing stops. When the audio context is suspended, as the
   * {@link GameEngine} does while the page is hidden, the music waits, and goes on with it.
   * @param src URL relative to the base
   * @param options
   * @param options.loop Loop the track (optional, default true)
   * @param options.volume 0 to 1 (optional, default 1)
   * @returns The element playing the music
   */
  playMusic (src: string, options: MusicOptions = {}): HTMLAudioElement {
    this.stopMusic()
    var element = this._createMusic(this.base + src)
    element.loop = options.loop === undefined ? true : !!options.loop
    this._music = { src, element, volume: options.volume === undefined ? 1 : options.volume, held: this._holding }
    this._applyVolume()
    if (!this._holding) this._startMusic(this._music)
    return element
  }

  _startMusic (music: Music): void {
    var playing = music.element.play()
    // Browsers refuse to play until the user has interacted with the page; the track simply does not start
    if (playing && playing.catch) playing.catch(() => {})
  }

  /** Stop the music. */
  stopMusic (): void {
    if (this._music) this._music.element.pause()
    this._music = null
  }

  /** The URL of the music playing, or null. */
  get music (): string | null { return this._music ? this._music.src : null }

  /**
   * Play an effect.
   * @param src URL relative to the base
   * @param options
   * @param options.volume 0 to 1 (optional, default 1)
   * @param options.loop Loop until stopped (optional)
   * @returns Resolves when the effect ends or is stopped
   */
  playEffect (src: string, options: EffectOptions = {}): Promise<void> {
    if (this.exclusiveEffects) this.stopEffects()
    var token = this._effectToken = {}
    this._lastEffect = this.load(src).then((buffer) => new Promise<void>((resolve) => {
      if (!buffer || (this.exclusiveEffects && this._effectToken !== token)) return resolve()
      var source = this.context.createBufferSource()
      var gain = this.context.createGain()
      gain.gain.value = options.volume == null ? 1 : options.volume
      source.buffer = buffer
      source.loop = !!options.loop
      source.connect(gain).connect(this._channels.effects)
      source.onended = () => { this._effects.delete(source); resolve() }
      this._effects.add(source)
      source.start()
    }))
    return this._lastEffect
  }

  /** Stop every playing effect. */
  stopEffects (): void {
    for (var source of this._effects) {
      try { source.stop() } catch (e) {}
    }
    this._effects.clear()
    this._effectToken = null
  }

  /** Whether any effect is playing. */
  get effectPlaying (): boolean { return this._effects.size > 0 }

  /**
   * Wait for the most recently started effect to finish.
   */
  waitEffect (): Promise<void> {
    return this._lastEffect || Promise.resolve()
  }

  /**
   * Play a looping background sound. If it is already playing only its volume changes; otherwise the
   * previous background fades out.
   * @param src URL relative to the base
   * @param options
   * @param options.volume 0 to 1 (optional, default 1)
   */
  playBackground (src: string, options: { volume?: number | null } = {}): Promise<void> | void {
    var volume = options.volume == null ? 1 : options.volume
    if (this._background && this._background.src === src) return this.setBackgroundVolume(volume)
    this.stopBackground()
    var bg: Background = { src, volume, gain: this.context.createGain(), source: null }
    bg.gain.gain.value = 0
    bg.gain.connect(this._channels.background)
    this._background = bg
    return this.load(src).then((buffer) => {
      if (!buffer || this._background !== bg) return
      bg.source = this.context.createBufferSource()
      bg.source.buffer = buffer
      bg.source.loop = true
      bg.source.connect(bg.gain)
      bg.source.start()
      bg.gain.gain.setTargetAtTime(bg.volume, this.context.currentTime, this.fade)
    })
  }

  /** The URL of the background sound, or null. */
  get background (): string | null { return this._background ? this._background.src : null }

  /**
   * Change the background volume.
   * @param volume 0 to 1
   */
  setBackgroundVolume (volume: number): void {
    if (!this._background) return
    this._background.volume = volume
    this._background.gain.gain.setTargetAtTime(volume, this.context.currentTime, this.fade)
  }

  /** Silence the background without losing its place. */
  pauseBackground (): void {
    if (this._background) this._background.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.05)
  }

  /** Bring the background back after [pauseBackground()]{@link SoundManager#pauseBackground}. */
  resumeBackground (): void {
    if (this._background) this._background.gain.gain.setTargetAtTime(this._background.volume, this.context.currentTime, 0.1)
  }

  /** Fade out and stop the background. */
  stopBackground (): void {
    const bg = this._background
    if (!bg) return
    this._background = null
    bg.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.1)
    setTimeout(() => { if (bg.source) bg.source.stop() }, 500)
  }
}


/** A window that may have only Safari's prefixed audio context. */
type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }

/** The options of a {@link SoundManager}. */
export interface SoundManagerOptions {
  base?: string
  exclusiveEffects?: boolean
  context?: AudioContext
  createMusic?: (src: string) => HTMLAudioElement
}

/** A layer of a sound for [play()]{@link SoundManager#play}, given as an object. */
export interface SoundLayerOptions {
  src: string
  loop?: boolean
  loopStart?: number
  loopEnd?: number
}

/** A layer of a {@link SoundHandle}'s sound, with the play options applied. */
export interface SoundLayer {
  src: string
  loop: boolean
  loopStart?: number
  loopEnd?: number
}

/** How [play()]{@link SoundManager#play} plays a sound. */
export interface SoundPlayOptions {
  channel?: string
  loop?: boolean
  loopStart?: number
  loopEnd?: number
  volume?: number | null
  offset?: number
  duration?: number
  rate?: number
  pan?: number
}

/** Where a listener is and faces, for {@link SoundManager.positional}: `ang` in radians from the x axis. */
export interface Listener {
  x: number
  y: number
  ang?: number
}

/** The options of {@link SoundManager.positional}. */
export interface PositionalOptions {
  range?: number
  mirror?: boolean
}

/** How loud and from which side a sound is heard, as {@link SoundManager.positional} gives it. */
export interface Positional {
  volume: number
  pan: number
}

/** How [playMusic()]{@link SoundManager#playMusic} plays a track. */
export interface MusicOptions {
  loop?: boolean
  volume?: number
}

/** How [playEffect()]{@link SoundManager#playEffect} plays an effect. */
export interface EffectOptions {
  volume?: number | null
  loop?: boolean
}

/** The background sound playing. */
interface Background {
  src: string
  volume: number
  gain: GainNode
  source: AudioBufferSourceNode | null
}

/** The music playing. */
interface Music {
  src: string
  element: HTMLAudioElement
  volume: number
  /** It waits for the context to run again. */
  held: boolean
}

export { SoundHandle }
export default SoundManager
