import { describe, it, expect } from 'vitest'
import { SoundVoices } from '../../../index.ts'
import { SoundPlayer } from '../src/SoundPlayer.ts'
import type { SoundManager, VoiceHandle } from '../../../index.ts'
import type { SoundCue, SoundsData } from '../common/types.ts'

/** A sound the fake manager was asked to play. */
interface FakeHandle {
  src: string
  options: Record<string, unknown>
  playing: boolean
  stop (): void
}

// A Web Audio context just enough for the SoundManager the player makes for itself
function fakeContext (): AudioContext {
  return { destination: {}, addEventListener () {}, createGain: () => ({ gain: { value: 1 }, connect () {} }) } as unknown as AudioContext
}

// A manager that records what it is asked to play: each sound a handle that plays until stopped
class FakeManager {
  declare played: FakeHandle[]
  declare volume: number

  constructor () {
    this.played = []
    this.volume = 1
  }

  play (src: string, options: Record<string, unknown> = {}): FakeHandle {
    const handle: FakeHandle = { src, options, playing: true, stop () { this.playing = false } }
    this.played.push(handle)
    return handle
  }
}

const SOUNDS: SoundsData = {
  effects: { 1: { start: 0, seconds: 0.5, priority: 1 }, 2: { start: 0.55, seconds: 0.5, priority: 5 }, 7: { start: 1.1, seconds: 2, priority: 0 } },
  tunes: { 3: { seconds: 20, loop: 18, next: 3 }, 4: { seconds: 10, loop: 9, next: 0 } }
}

// The player's fake manager, and a voice's sound (numbered with its effect)
const fake = (p: SoundPlayer): FakeManager => p.manager as unknown as FakeManager
const voice = (p: SoundPlayer, n: number) => p.voices.playing(n) as VoiceHandle & { number?: number }

function player (): SoundPlayer {
  const p = new SoundPlayer({ context: fakeContext(), sounds: SOUNDS })
  p.manager = new FakeManager() as unknown as SoundManager
  p.voices = new SoundVoices({ manager: p.manager, count: 4 })
  return p
}

describe('SoundPlayer', () => {
  it('should build its own manager and four voices', () => {
    const p = new SoundPlayer({ context: fakeContext(), sounds: SOUNDS })
    expect(p.manager.base).toEqual('data/sounds/')
    expect(p.voices.list.length).toEqual(4)
    expect(p.level).toEqual(0xff)
    expect(p.target).toEqual(0xff)
  })

  it('should play an effect out of the effects\' file, from its start for its length, on its channel, numbered and with its priority', () => {
    const p = player()
    p.cue({ name: 'sound', data: { number: 2, channel: 2 } })
    expect(fake(p).played.length).toEqual(1)
    expect(fake(p).played[0].src).toEqual('effects.flac')
    expect(fake(p).played[0].options.offset).toEqual(0.55)
    expect(fake(p).played[0].options.duration).toEqual(0.5)
    expect(voice(p, 2).number).toEqual(2)
    expect(voice(p, 2).priority).toEqual(5)
  })

  it('should keep the channel within the four', () => {
    const p = player()
    p.cue({ name: 'sound', data: { number: 1, channel: 6 } })
    expect(p.voices.playing(2)).not.toBeNull()
  })

  it('should ignore an effect it has no sound for', () => {
    const p = player()
    p.cue({ name: 'sound', data: { number: 99, channel: 0 } })
    expect(fake(p).played.length).toEqual(0)
  })

  it('should not cut an effect of higher priority', () => {
    const p = player()
    p.effect(2, 0)
    p.effect(1, 0)
    expect(fake(p).played.length).toEqual(1)
    expect(voice(p, 0).number).toEqual(2)
  })

  it('should cut an effect of lower or equal priority', () => {
    const p = player()
    p.effect(1, 0)
    const first = p.voices.playing(0)
    p.effect(2, 0)
    expect(first!.playing).toBe(false)
    expect(voice(p, 0).number).toEqual(2)
  })

  it('should play the hum on channel 3', () => {
    const p = player()
    p.cue({ name: 'hum', data: { number: 7 } })
    expect(voice(p, 3).number).toEqual(7)
  })

  it('should not restart the hum already playing', () => {
    const p = player()
    p.hum(7)
    p.hum(7)
    expect(fake(p).played.length).toEqual(1)
  })

  it('should start another hum in place of the one playing', () => {
    const p = player()
    p.hum(7)
    p.hum(1)
    expect(fake(p).played.length).toEqual(2)
    expect(voice(p, 3).number).toEqual(1)
  })

  it('should start a tune on the music channel when the tune changes', () => {
    const p = player()
    p.tuneIs(4)
    expect(fake(p).played.length).toEqual(1)
    expect(fake(p).played[0].src).toEqual('tune-4.flac')
    expect(fake(p).played[0].options.channel).toEqual('music')
    expect(fake(p).played[0].options.loop).toBe(false)
    expect(fake(p).played[0].options.loopEnd).toBeUndefined()
  })

  it('should not restart the tune already playing', () => {
    const p = player()
    p.tuneIs(4)
    p.tuneIs(4)
    expect(fake(p).played.length).toEqual(1)
  })

  it('should loop a tune whose number has its top bit set', () => {
    const p = player()
    p.tuneIs(0x84)
    expect(fake(p).played[0].src).toEqual('tune-4.flac')
    expect(fake(p).played[0].options.loop).toBe(true)
    expect(fake(p).played[0].options.loopEnd).toEqual(9)
  })

  it('should loop a tune that goes on to itself', () => {
    const p = player()
    p.tuneIs(3)
    expect(fake(p).played[0].options.loop).toBe(true)
    expect(fake(p).played[0].options.loopEnd).toEqual(18)
  })

  it('should stop the tune for the next, and for none', () => {
    const p = player()
    p.tuneIs(3)
    const first = p.tune
    p.tuneIs(4)
    expect(first!.playing).toBe(false)
    const second = p.tune
    p.tuneIs(0)
    expect(second!.playing).toBe(false)
    expect(p.tune).toBeNull()
  })

  it('should leave a tune fading out with the volume to end with the fade', () => {
    const p = player()
    p.tuneIs(3)
    p.cue({ name: 'volume', data: { target: 0, step: 0x40 } })
    p.tuneIs(0)
    expect(p.tune!.playing).toBe(true)
  })

  it('should fade the volume a step each 50th of a second toward its target', () => {
    const p = player()
    p.cue({ name: 'volume', data: { target: 0x7f, step: 0x10 } })
    p.update(1 / 50 + 0.0001)
    expect(p.level).toEqual(0xef)
    expect(p.manager.volume).toBeCloseTo(0xef / 0xff)
    p.update(3 / 50)
    expect(p.level).toEqual(0xbf)
  })

  it('should stop the fade at its target', () => {
    const p = player()
    p.fade(0xf0, 0x40)
    p.update(1)
    expect(p.level).toEqual(0xf0)
    expect(p.manager.volume).toBeCloseTo(0xf0 / 0xff)
  })

  it('should fade up as well as down', () => {
    const p = player()
    p.level = 0x10
    p.fade(0x30, 0x10)
    p.update(0.05)
    expect(p.level).toEqual(0x30)
  })

  it('should not change the volume without a step', () => {
    const p = player()
    p.fade(0, 0)
    p.update(1)
    expect(p.level).toEqual(0xff)
    expect(p.manager.volume).toEqual(1)
  })

  it('should stop every sound when the volume reaches 0', () => {
    const p = player()
    p.effect(1, 0)
    p.hum(7)
    p.tuneIs(3)
    const tune = p.tune
    p.fade(0, 0xff)
    p.update(0.05)
    expect(p.level).toEqual(0)
    expect(p.manager.volume).toEqual(0)
    expect(p.voices.playing(0)).toBeNull()
    expect(p.voices.playing(3)).toBeNull()
    expect(tune!.playing).toBe(false)
    expect(p.tune).toBeNull()
  })

  it('should silence everything and put the volume back to full on silence', () => {
    const p = player()
    p.effect(1, 1)
    p.tuneIs(3)
    p.level = 0x20
    p.target = 0
    p.manager.volume = 0.1
    p.cue({ name: 'silence', data: {} })
    expect(p.voices.playing(1)).toBeNull()
    expect(p.tune).toBeNull()
    expect(p.level).toEqual(0xff)
    expect(p.target).toEqual(0xff)
    expect(p.manager.volume).toEqual(1)
  })

  it('should ignore a cue it does not know', () => {
    const p = player()
    expect(() => p.cue({ name: 'other', data: {} } as unknown as SoundCue)).not.toThrow()
    expect(fake(p).played.length).toEqual(0)
  })
})
