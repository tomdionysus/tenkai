import SoundManager from './SoundManager.ts'
import SoundVoices from './SoundVoices.ts'
import type GameEngine from './GameEngine.ts'

/**
 * SoundBoard plays a game's sounds by number, as old games call them: each number a sound file at a rate, some
 * numbers a phrase of others played one after another ("unit" "deployed"). Effects take turns on a few
 * {@link SoundVoices} (as a driver alternates its channels), a new one replacing what that voice played; speech goes
 * on the {@link SoundManager}'s voice channel, a new line stopping the last. It stays silent until the player's
 * first click or key (`unlock`, the browser's rule), then loads every sound.
 *
 * @example
const sounds = new SoundBoard({
  engine: game,
  base: 'sounds/',
  sounds: { 3: { file: 'click.wav' }, 20: { file: 'unit.wav', speech: true }, 21: { file: 'deployed.wav', speech: true } },
  phrases: { 14: [20, 21] },
  voices: 2
})
game.addEventListener('mousedown', () => sounds.unlock())
sounds.play(14)
sounds.keep(5)   // each frame while the alarm should sound: started again whenever it ends
sounds.stop(5)
sounds.toggle('speech')   // the setup screen's SPEECH OFF: the speech group silent until toggled again
 */
class SoundBoard {
  declare engine: SoundBoardEngine
  declare base: string
  declare sounds: Record<number, BoardSound>
  declare phrases: Record<number, number[]>
  declare count: number
  declare channel: string
  declare makeManager: (context: AudioContext) => SoundManager
  declare manager: SoundManager | null
  declare voices: SoundVoices | null
  declare turn: number
  /** The number each voice last played. */
  declare numbers: Array<number | null>
  /** Each group switched off, by name (a group not here is on). */
  declare off: Record<string, boolean>

  /**
   * @param options
   * @property engine Its audio context, unlocked on the first gesture
   * @property base Where the files are (default '')
   * @property sounds By number: `{ file, rate, speech, group }` (rate default 1; the group it is switched
   *   on and off with, default 'speech' for speech and 'effects' for the rest)
   * @property phrases By number: the numbers played in turn (optional)
   * @property voices Voices the effects take turns on (default 2)
   * @property channel The effects' SoundManager channel (default 'effects')
   * @property manager `(context) => SoundManager`, to make it some other way (optional)
   */
  constructor (options: SoundBoardOptions) {
    this.engine = options.engine
    this.base = options.base || ''
    this.sounds = options.sounds
    this.phrases = options.phrases || {}
    this.count = options.voices || 2
    this.channel = options.channel || 'effects'
    this.makeManager = options.manager || ((context: AudioContext) => new SoundManager({ base: this.base, context }))
    this.manager = null
    this.voices = null
    this.turn = 0
    this.numbers = new Array(this.count).fill(null)
    this.off = {}
  }

  /** A sound's group: its own, else 'speech' or 'effects'. */
  groupOf (s: BoardSound): string {
    return s.group || (s.speech ? 'speech' : 'effects')
  }

  /** Whether a group of sounds is on. */
  enabled (group: string): boolean {
    return !this.off[group]
  }

  /** A group switched on or off: its sounds not played while off. */
  enable (group: string, on: boolean): void {
    if (on) delete this.off[group]
    else this.off[group] = true
  }

  /** A group switched the other way; answers whether it is on now. */
  toggle (group: string): boolean {
    this.enable(group, !this.enabled(group))
    return this.enabled(group)
  }

  /** Whether it can play (after the first gesture). */
  get ready (): boolean {
    return !!this.manager
  }

  /** The first click or key: the audio context unlocked and every sound loaded. */
  unlock (): void {
    if (this.manager) return
    this.engine.unlockAudio()
    if (!this.engine.audioContext) return
    this.manager = this.makeManager(this.engine.audioContext)
    this.voices = new SoundVoices({ manager: this.manager, count: this.count })
    var files = new Set(Object.values(this.sounds).map((s) => s.file))
    this.manager.preload(Array.from(files))
  }

  /** Plays a sound or a phrase by number; resolves when it has ended. */
  async play (n: number): Promise<void> {
    if (!this.manager) return
    var phrase = this.phrases[n]
    if (!phrase) return this.one(n)
    for (var part of phrase) await this.one(part)
  }

  /** One sound: speech on the voice channel, an effect on the next voice in turn. Resolves when it has ended. */
  one (n: number): Promise<void> {
    var s = this.sounds[n]
    if (!s || !this.manager || !this.enabled(this.groupOf(s))) return Promise.resolve()
    var options = { rate: s.rate || 1 }
    if (s.speech) return this.manager.playVoice(s.file, options).ended
    this.turn = (this.turn + 1) % this.count
    var handle = this.voices!.play(this.turn, s.file, Object.assign({ channel: this.channel }, options))
    if (handle) this.numbers[this.turn] = n
    return handle ? handle.ended : Promise.resolve()
  }

  /** Whether effect n is playing on a voice. */
  playing (n: number): boolean {
    const voices = this.voices
    if (!voices) return false
    return this.numbers.some((m, v) => m === n && !!voices.playing(v))
  }

  /** Effect n played unless it is playing already: called while a sound should go on (an alarm). */
  keep (n: number): void {
    if (!this.playing(n)) this.one(n)
  }

  /** Effect n stopped on every voice playing it. */
  stop (n: number): void {
    const voices = this.voices
    if (!voices) return
    this.numbers.forEach((m, v) => {
      var h = m === n && voices.playing(v)
      if (h) h.stop()
    })
  }
}

/** What a {@link SoundBoard} needs of its engine: the shared audio context, unlocked on the first gesture. */
export type SoundBoardEngine = Pick<GameEngine, 'audioContext' | 'unlockAudio'>

/** A sound of a {@link SoundBoard}, by number. */
export interface BoardSound {
  file: string
  /** (optional, default 1) */
  rate?: number
  /** Played on the voice channel (optional) */
  speech?: boolean
  /** The group it is switched on and off with (optional, default 'speech' for speech and 'effects' for the rest) */
  group?: string
}

/** The options of a {@link SoundBoard}. */
export interface SoundBoardOptions {
  engine: SoundBoardEngine
  base?: string
  sounds: Record<number, BoardSound>
  phrases?: Record<number, number[]>
  voices?: number
  channel?: string
  manager?: (context: AudioContext) => SoundManager
}

export default SoundBoard
