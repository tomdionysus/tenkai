/**
 * The timing side of iMUSE: an original MIDI song played silently, so the game can ask what iMUSE would have
 * told it (which beat the music is on, whether it is still playing) and so its markers fire the triggers
 * scripts queue. What is heard comes from the Special Edition's recordings instead.
 *
 * iMUSE songs are format 2 MIDI files: several independent tracks, with iMUSE system-exclusive events
 * (manufacturer 0x7D) for markers, loops and "hook" jumps between tracks that scripts arm.
 */
import type { Song, SongEvent } from './types.ts'

const TICKS_PER_BEAT = 480

/** A loop a song is in: how many more times, from where back to where. */
export interface SongLoop {
  count: number
  toBeat: number
  toTick: number
  fromBeat: number
  fromTick: number
}

/** Find and parse the MIDI file inside a SOUN block. */
function parseSong (block: Uint8Array): Song | null {
  var at = -1
  for (var i = 0; i + 4 < block.length; i++) {
    if (block[i] === 0x4D && block[i + 1] === 0x54 && block[i + 2] === 0x68 && block[i + 3] === 0x64) {
      at = i
      break
    }
  }
  if (at < 0) return null
  var be16 = (o: number) => (block[o] << 8) | block[o + 1]
  var be32 = (o: number) => ((block[o] << 24) | (block[o + 1] << 16) | (block[o + 2] << 8) | block[o + 3]) >>> 0
  var ntracks = be16(at + 10)
  var ppqn = be16(at + 12)
  var p = at + 8 + be32(at + 4)
  var tracks: SongEvent[][] = []
  for (var t = 0; t < ntracks && p + 8 <= block.length; t++) {
    if (be32(p) !== 0x4D54726B) break
    var len = be32(p + 4)
    tracks.push(parseTrack(block, p + 8, p + 8 + len, ppqn))
    p += 8 + len
  }
  return { ppqn, tracks }
}

function parseTrack (d: Uint8Array, p: number, end: number, ppqn: number): SongEvent[] {
  var events: Array<SongEvent | null> = []
  var tick = 0
  var status = 0
  var varlen = () => {
    var v = 0
    var b: number
    do {
      b = d[p++]
      v = (v << 7) | (b & 0x7F)
    } while (b & 0x80 && p < end)
    return v
  }
  // Ticks in the file's resolution, scaled to iMUSE's 480 a beat
  var scale = TICKS_PER_BEAT / ppqn
  while (p < end) {
    tick += varlen()
    var t = Math.round(tick * scale)
    var b = d[p]
    if (b & 0x80) {
      status = b
      p++
    }
    if (status === 0xFF) {
      var type = d[p++]
      var len = varlen()
      if (type === 0x51) events.push({ tick: t, type: 'tempo', value: (d[p] << 16) | (d[p + 1] << 8) | d[p + 2] })
      if (type === 0x2F) events.push({ tick: t, type: 'end' })
      p += len
      status = 0
    } else if (status === 0xF0 || status === 0xF7) {
      var slen = varlen()
      var data = d.subarray(p, p + slen)
      p += slen
      if (data[0] === 0x7D) events.push(sysex(data.subarray(1), t))
      status = 0
    } else {
      var kind = status & 0xF0
      p += (kind === 0xC0 || kind === 0xD0) ? 1 : 2
    }
  }
  var last = events.length ? events[events.length - 1]!.tick : 0
  if (!events.length || events[events.length - 1]!.type !== 'end') events.push({ tick: Math.max(last, Math.round(tick * scale)), type: 'end' })
  return events.filter((e) => e !== null)
}

// Bytes after the code are often sent two nibbles to a byte
function nibbles (src: Uint8Array): number[] {
  var out: number[] = []
  for (var i = 0; i + 1 < src.length; i += 2) out.push(((src[i] << 4) & 0xFF) | (src[i + 1] & 0x0F))
  return out
}

function sysex (msg: Uint8Array, tick: number): SongEvent | null {
  var code = msg[0]
  var be = (b: ArrayLike<number>, o: number) => (b[o] << 8) | b[o + 1]
  switch (code) {
    case 48: {
      var j = nibbles(msg.subarray(2))
      return { tick, type: 'jump', hook: j[0], track: be(j, 1), beat: be(j, 3), beatTick: be(j, 5) }
    }
    case 64: {
      var ids: number[] = []
      for (var i = 2; i < msg.length; i++) if (msg[i] !== 0xF7) ids.push(msg[i])
      return { tick, type: 'marker', ids }
    }
    case 80: {
      var l = nibbles(msg.subarray(2))
      return { tick, type: 'loop', count: be(l, 0), toBeat: be(l, 2), toTick: be(l, 4), fromBeat: be(l, 6), fromTick: be(l, 8) }
    }
    case 81: return { tick, type: 'endloop' }
  }
  return null
}

/** One song playing: where it is, and what happens as time passes. */
class SongPlayer {
  declare id: number
  declare song: Song | null
  declare onMarker: (id: number, marker: number) => void
  declare track: number
  declare tick: number
  declare index: number
  declare tempo: number
  declare speed: number
  declare loop: SongLoop | null
  declare hookJump: number[]
  declare active: boolean
  declare onTrackChange: ((track: number) => void) | null

  constructor (id: number, song: Song | null, onMarker: (id: number, marker: number) => void) {
    this.id = id
    this.song = song
    this.onMarker = onMarker
    this.track = 0
    this.tick = 0
    this.index = 0
    this.tempo = 500000
    this.speed = 128
    this.loop = null
    this.hookJump = [0, 0]
    this.active = !!song && song.tracks.length > 0
    this.onTrackChange = null
  }

  get beatIndex (): number { return Math.floor(this.tick / TICKS_PER_BEAT) + 1 }
  get musicTimer (): number { return Math.floor(this.tick * 2 / TICKS_PER_BEAT) }

  events (): SongEvent[] { return this.song!.tracks[this.track] || [] }

  /** Jump to a position in a track, as iMUSE does for hooks and loops. */
  jump (track: number, beat: number, tick: number): void {
    if (track !== this.track && this.song!.tracks[track]) {
      this.track = track
      if (this.onTrackChange) this.onTrackChange(track)
    }
    this.tick = Math.max(0, (beat - 1) * TICKS_PER_BEAT + tick)
    var ev = this.events()
    this.index = 0
    while (this.index < ev.length && ev[this.index].tick < this.tick) this.index++
  }

  /**
   * Fast-forward to a position, as iMUSE's scan does: events on the way are processed (tempo, loops,
   * markers) but hook jumps are not taken. Returns the seconds of music from the start of the track to there,
   * for the recording to seek to.
   */
  scan (track: number, beat: number, tick: number): number {
    if (!this.active) return -1
    if (beat === 0) beat = 1
    var target = (beat - 1) * TICKS_PER_BEAT + tick
    if (track !== this.track && this.song!.tracks[track]) {
      this.track = track
      if (this.onTrackChange) this.onTrackChange(track)
    }
    // Replay the track from its start silently, timing it, up to the target
    var ev = this.events()
    var tempo = 500000
    var at = 0
    var seconds = 0
    var scanning = this.loop
    this.loop = null
    for (var i = 0; i < ev.length && ev[i].tick < target; i++) {
      var e = ev[i]
      seconds += (e.tick - at) / (1e6 / tempo * TICKS_PER_BEAT)
      at = e.tick
      if (e.type === 'tempo') tempo = e.value
      else if (e.type === 'loop' || e.type === 'endloop') this.handle(e)
      else if (e.type === 'marker' && e.tick >= this.tick) this.handle(e)
    }
    if (!this.loop) this.loop = scanning
    seconds += (target - at) / (1e6 / tempo * TICKS_PER_BEAT)
    this.tempo = tempo
    this.tick = target
    this.index = i
    return seconds
  }

  setHook (cls: number, value: number): void {
    if (cls === 0 && value !== this.hookJump[0]) {
      this.hookJump[1] = this.hookJump[0]
      this.hookJump[0] = value
    }
  }

  /** Advance by some seconds of play. */
  advance (seconds: number): void {
    var guard = 0
    while (this.active && seconds > 0 && guard++ < 10000) {
      if (this.speed === 0) return
      var rate = 1e6 / this.tempo * TICKS_PER_BEAT * this.speed / 128
      var ev = this.events()
      var next = this.index < ev.length ? ev[this.index] : null
      var target = next ? next.tick : Infinity
      if (this.loop && this.loop.count) {
        var from = (this.loop.fromBeat - 1) * TICKS_PER_BEAT + this.loop.fromTick
        if (from >= this.tick && from < target) target = from
      }
      var need = (target - this.tick) / rate
      if (need > seconds) {
        this.tick += seconds * rate
        return
      }
      seconds -= need
      this.tick = target
      if (this.loop && this.loop.count && this.tick >= (this.loop.fromBeat - 1) * TICKS_PER_BEAT + this.loop.fromTick) {
        this.loop.count--
        this.jump(this.track, this.loop.toBeat, this.loop.toTick)
        continue
      }
      if (next && next.tick <= this.tick) {
        this.index++
        this.handle(next)
      }
    }
  }

  handle (e: SongEvent): void {
    switch (e.type) {
      case 'tempo': this.tempo = e.value; break
      case 'marker': for (var id of e.ids) this.onMarker(this.id, id); break
      case 'loop':
        if (e.toBeat + 1 < e.fromBeat) this.loop = { count: e.count, toBeat: Math.max(1, e.toBeat), toTick: e.toTick, fromBeat: e.fromBeat, fromTick: e.fromTick }
        break
      case 'endloop': this.loop = null; break
      case 'jump':
        if (e.hook && this.hookJump[0] !== e.hook) break
        if (e.hook && e.hook < 0x80) {
          this.hookJump[0] = this.hookJump[1]
          this.hookJump[1] = 0
        }
        this.jump(e.track, e.beat, e.beatTick)
        break
      case 'end': this.active = false; break
    }
  }
}

export { parseSong, SongPlayer, TICKS_PER_BEAT }
