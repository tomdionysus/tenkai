/**
 * Sound for the SCUMM engine, from the Special Edition's recordings of the original audio.
 *
 * The game's music is iMUSE songs, recorded in the SE as cues "track<number>" with "track<number>_<k>" for each
 * of a song's MIDI tracks; effects are recorded one per sound number. The original songs still play here, silently,
 * for their timing: scripts ask which beat the music is on and wait for its markers. Speech has no number in the classic game: like the SE, this
 * finds the recording whose text best matches each line as it is shown.
 *
 * What scripts can see (whether a sound is still running, the music timer) is kept here in game time, so the
 * game behaves the same with or without audio output. `output` does the playing: `playMusic(id, name, cue)`,
 * `stopMusic(id)`, `playSfx(id)`, `stopSfx(id)`, `say(name)`, `stopSpeech()`, `speaking()`.
 */
import { SongPlayer, TICKS_PER_BEAT } from './midi.ts'
import type { Engine } from './engine.ts'
import type { GameData, MusicClip, Song, SoundManifest } from './types.ts'

const MUSIC_FROM = 100

/** What plays the recordings: music cues by song, effects by sound number, and speech lines by file name. */
export interface SoundOutput {
  playMusic (id: number, name: string, cue: MusicClip[]): void
  /** Move a song's recording to a time (optional) */
  seekMusic? (id: number, seconds: number): void
  /** Stop a song, or with no number, all of them */
  stopMusic (id?: number): void
  playSfx (id: number): void
  /** Stop an effect, or with no number, all of them */
  stopSfx (id?: number): void
  say (name: string): void
  stopSpeech (): void
  speaking (): boolean
}

/** A recorded line of speech, from the manifest, with the hash of its first four letters. */
export interface SpeechEntry {
  hash: number
  room: number
  script: number
  offset: number
  messageIndex: number
  isEgo: number
  wait: number
  text: string
  name: string
  hash4: number
}

/** A queued iMUSE command, or the trigger (sound and marker) the commands after it wait for. */
interface QueueItem {
  trigger: boolean
  a: number[]
}

class Sound {
  declare manifest: SoundManifest
  declare output: SoundOutput | null
  declare data: GameData | null
  declare jiffy: number
  declare players: Map<number, SongPlayer>
  declare songs: Map<number, Song | null>
  /** The jiffy each running effect ends, by sound number */
  declare sfx: Map<number, number>
  declare kludgeQueue: number[][]
  declare queue: QueueItem[]
  declare queueAdding: boolean
  declare queueSound: number
  declare queueMarker: number
  declare triggerCount: number
  declare speechByHash: Map<number, SpeechEntry[]>
  declare scriptForSpeech: number
  declare offsetForSpeech: number

  constructor (manifest: SoundManifest | null, output: SoundOutput | null) {
    this.manifest = manifest || {}
    this.output = output || null
    this.data = null
    this.jiffy = 0
    this.players = new Map()
    this.songs = new Map()
    this.sfx = new Map()
    this.kludgeQueue = []
    this.clearQueue()
    var speech = this.manifest.speech || []
    this.speechByHash = new Map()
    for (var e of speech) {
      var entry: SpeechEntry = { hash: e[0], room: e[1], script: e[2], offset: e[3], messageIndex: e[4], isEgo: e[5], wait: e[6], text: e[7], name: e[8], hash4: fourCharHash(e[7]) }
      if (!this.speechByHash.has(entry.hash)) this.speechByHash.set(entry.hash, [])
      this.speechByHash.get(entry.hash)!.push(entry)
    }
    this.scriptForSpeech = 0
    this.offsetForSpeech = 0
  }

  /** The game's data, for the original songs' timing. */
  attach (data: GameData): void { this.data = data }

  /** Advance game time by a number of jiffies: songs move on, finished effects stop running. */
  advance (jiffies: number): void {
    this.jiffy += jiffies
    for (var [id, end] of this.sfx) if (end <= this.jiffy) this.sfx.delete(id)
    for (var player of [...this.players.values()]) {
      player.advance(jiffies / 60)
      if (!player.active) this.endSong(player.id)
    }
  }

  cueName (id: number, track: number): string | null {
    var cues = this.manifest.music ? this.manifest.music.cues : null
    if (!cues) return null
    var name = 'track' + id + (track ? '_' + track : '')
    return cues[name] ? name : null
  }

  song (id: number): Song | null {
    if (!this.songs.has(id)) {
      this.songs.set(id, this.data ? this.data.song(id) : null)
    }
    return this.songs.get(id) ?? null
  }

  isMusic (id: number): boolean { return !!this.cueName(id, 0) || (id >= MUSIC_FROM && !!this.song(id)) }

  start (id: number): void {
    if (this.isMusic(id)) {
      this.stopSong(id)
      var player = new SongPlayer(id, this.song(id), (sound, marker) => this.handleMarker(sound, marker))
      if (!player.song) player.active = true
      player.onTrackChange = (track) => {
        var name = this.cueName(id, track)
        if (name && this.output) this.output.playMusic(id, name, this.manifest.music!.cues[name])
      }
      this.players.set(id, player)
      var name = this.cueName(id, 0)
      if (name && this.output) this.output.playMusic(id, name, this.manifest.music!.cues[name])
      return
    }
    var length = this.manifest.sfx ? this.manifest.sfx[id] : undefined
    if (length === undefined) return
    this.sfx.set(id, this.jiffy + Math.ceil(length * 60))
    if (this.output) this.output.playSfx(id)
  }

  endSong (id: number): void {
    this.players.delete(id)
    if (this.output) this.output.stopMusic(id)
  }

  stopSong (id: number): void {
    if (this.players.has(id)) this.endSong(id)
  }

  stop (id: number): void {
    this.stopSong(id)
    if (this.sfx.has(id)) {
      this.sfx.delete(id)
      if (this.output) this.output.stopSfx(id)
    }
  }

  stopAll (): void {
    for (var id of [...this.players.keys()]) this.endSong(id)
    this.sfx.clear()
    if (this.output) this.output.stopSfx()
  }

  isRunning (id: number): number {
    if (this.players.has(id)) return 1
    return this.sfx.has(id) ? 1 : 0
  }

  /** iMUSE commands: scripts queue them, then run the queue with -1; the last result goes to VAR_SOUNDRESULT. */
  kludge (items: number[], vm: Engine): void {
    if (items[0] === -1) {
      var result = 0
      for (var cmd of this.kludgeQueue) result = this.doCommand(cmd)
      this.kludgeQueue = []
      vm.vars[vm.VAR.SOUNDRESULT] = (result << 16) >> 16
      return
    }
    this.kludgeQueue.push(items)
  }

  /** iMUSE's doCommand, as ScummVM implements it for Monkey Island 2. */
  doCommand (a: number[]): number {
    var param = a[0] >> 8
    var cmd = a[0] & 0xFF
    if (param === 0) {
      switch (cmd) {
        case 8: this.start(a[1]); return 0
        case 9: this.stop(a[1]); return 0
        case 10: case 11: this.stopAll(); return 0
        case 13: return this.players.has(a[1]) ? 1 : 0
      }
      return 0
    }
    if (param !== 1) return -1
    var player = this.players.get(a[1])
    var needsPlayer = (1 << cmd) & 0x783FFF
    if (needsPlayer && !player) return -1
    switch (cmd) {
      case 0: case 19: return this.getParam(player!, a[2])
      case 6:
        // ScummVM ignores Monkey Island 2's pause of song 183 (Rapp's ashes), which races the animation
        if (!(player!.id === 183 && a[2] === 0)) player!.speed = a[2]
        return 0
      case 7: player!.jump(a[2], a[3], a[4]); return 0
      case 8: {
        var seconds = player!.scan(a[2], a[3], a[4])
        if (seconds < 0) return -1
        if (this.output && this.output.seekMusic) this.output.seekMusic(player!.id, seconds)
        return 0
      }
      case 9:
        if (a[3] + 1 < a[5]) player!.loop = { count: a[2], toBeat: Math.max(1, a[3]), toTick: a[4], fromBeat: a[5], fromTick: a[6] }
        return 0
      case 10: player!.loop = null; return 0
      case 12: case 20: player!.setHook(a[2], a[3]); return 0
      case 14: return this.enqueueTrigger(a[1], a[2])
      case 15: return this.enqueueCommand(a.slice(1, 8))
      case 16: this.clearQueue(); return 0
      case 23: return this.queryQueue(a[1])
    }
    return 0
  }

  getParam (player: SongPlayer, param: number): number {
    switch (param) {
      case 5: return player.speed
      case 6: return player.track
      case 7: return player.beatIndex
      case 8: return Math.floor(player.tick) % TICKS_PER_BEAT
      case 9: return player.loop ? player.loop.count : 0
      case 10: return player.loop ? player.loop.toBeat : 0
      case 11: return player.loop ? player.loop.toTick : 0
      case 12: return player.loop ? player.loop.fromBeat : 0
      case 13: return player.loop ? player.loop.fromTick : 0
    }
    return 0
  }

  clearQueue (): void {
    this.queue = []
    this.queueAdding = false
    this.queueSound = 0
    this.queueMarker = 0
    this.triggerCount = 0
  }

  enqueueTrigger (sound: number, marker: number): number {
    this.queue.push({ trigger: true, a: [sound, marker] })
    this.queueAdding = true
    this.queueSound = sound
    this.queueMarker = marker
    return 0
  }

  enqueueCommand (args: number[]): number {
    if (args[0] === -1) {
      this.queueAdding = false
      this.triggerCount++
      return 0
    }
    this.queue.push({ trigger: false, a: args })
    return 0
  }

  queryQueue (param: number): number {
    var head = this.queue[0]
    switch (param) {
      case 0: return this.triggerCount
      case 1: return head ? head.a[0] : -1
      case 2: return head ? head.a[1] : 0xFF
    }
    return -1
  }

  /** A song reached a marker: if it is the trigger at the head of the queue, run the commands behind it. */
  handleMarker (id: number, data: number): void {
    var head = this.queue[0]
    if (!head || (this.queueAdding && this.queueSound === id && data === this.queueMarker)) return
    if (!head.trigger || head.a[0] !== id || head.a[1] !== data) return
    this.triggerCount--
    this.queue.shift()
    while (this.queue.length && !this.queue[0].trigger) {
      var c = this.queue.shift()!
      this.doCommand(c.a)
    }
  }

  /** iMUSE's music timer: half-beats into the song furthest along. */
  musicTimer (): number {
    var best = 0
    for (var p of this.players.values()) best = Math.max(best, p.musicTimer)
    return best
  }

  /** Remember where a print instruction is, which the speech matching uses. */
  setSpeechContext (script: number, offset: number): void {
    this.scriptForSpeech = script & 0xFFFF
    this.offsetForSpeech = offset & 0xFFFF
  }

  /** Start the recording of the line about to be shown, if there is one. */
  say (buffer: Uint8Array, pos: number, room: number, actor: number, numWaits: number): boolean {
    var text = currentString(buffer, pos)
    var entry = this.findSpeech(text, room, actor, numWaits)
    if (entry && this.output) this.output.say(entry.name)
    return !!entry
  }

  stopTalk (): void {
    if (this.output) this.output.stopSpeech()
  }

  talkRunning (): boolean {
    return this.output ? this.output.speaking() : false
  }

  findSpeech (msg: string, room: number, actor: number, numWaits: number): SpeechEntry | null {
    var hash = stringHash(msg)
    if (!hash) return null
    var list = this.speechByHash.get(hash)
    if (!list) return null
    var hash4 = fourCharHash(msg)
    var best: SpeechEntry | null = null
    var bestScore = 0x40000000
    for (var e of list) {
      if (e.messageIndex !== numWaits || e.hash4 !== hash4) continue
      var score = Math.abs(this.offsetForSpeech - e.offset - 7)
      if (e.room === room) {
        if (e.script && e.script !== this.scriptForSpeech) score = 10000
      } else {
        score += 10000
      }
      score -= 10 * similarity(e.text, msg)
      if (actor === 255) {
        if (e.isEgo === 1) score += 2000
      } else if ((actor === 1 ? 1 : 0) !== e.isEgo) {
        score += 20000
      }
      if (score < bestScore) {
        bestScore = score
        best = e
      }
    }
    return best
  }
}

/** A message as plain text up to its first wait, the way the SE hashes it. */
function currentString (buf: Uint8Array, pos: number): string {
  var out = ''
  for (var i = pos; i < buf.length && buf[i]; i++) {
    var c = buf[i]
    if (c === 0xFF || c === 0xFE) {
      var code = buf[++i]
      if (code === 1) out += '\n'
      else if (code === 2 || code === 3) break
      continue
    }
    if (c === 13) out += '\n'
    else if (c !== 64 && c !== 8) out += String.fromCharCode(c)
  }
  return out
}

function stringHash (s: string): number {
  var hash = 0
  var multiplier = 0x1EDD
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i)
    if (c >= 97 && c <= 122) c -= 32
    if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90)) {
      multiplier++
      hash = (hash ^ Math.imul(multiplier, c)) | 0
    }
  }
  return hash
}

function fourCharHash (s: string): number {
  var hash = 0
  var count = 0
  for (var i = 0; i < s.length && count < 4; i++) {
    var c = s.charCodeAt(i)
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      hash = (hash * 16) | (c & 0xF)
      count++
    }
  }
  return hash
}

function similarity (s1: string, s2: string): number {
  var total = 0
  var lastMatch = 0
  if (!s1.length) return 0
  for (var w = 3; w - 3 < s1.length; w++) {
    var c = s1.charCodeAt(w - 3)
    if (!((c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57))) continue
    var n = c & 0x1F
    var penalty = 9
    var start = w - 6 <= 0 ? 0 : w - 6
    var end = w
    if (start <= end) {
      while (start < s2.length) {
        if ((s2.charCodeAt(start) & 0x1F) === n) {
          var diff = w - start - 3
          if (lastMatch === diff) {
            penalty = 0
          } else {
            penalty = diff * diff
            lastMatch = diff
          }
          break
        }
        if (++start > end) break
      }
    }
    total -= penalty
  }
  return total
}

export { Sound, stringHash, currentString }
