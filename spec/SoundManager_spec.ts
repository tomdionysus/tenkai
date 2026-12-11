import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { Mock } from 'vitest'
import SoundManager from '../lib/SoundManager.ts'
import { stub } from './helpers/spies.ts'

// A buffer source the spec ends and looks at; the manager sets its onended and loop points
interface FakeSource {
  playbackRate: { value: number }
  connect (next: unknown): unknown
  start: Mock
  stop: Mock
  onended: () => void
  loop?: boolean
  loopStart?: number
  loopEnd?: number
}

interface FakeGain {
  gain: { value: number, setTargetAtTime: Mock }
  connect?: (next: unknown) => unknown
}

interface FakePanner {
  pan: { value: number }
  connect (next: unknown): unknown
}

interface FakeAudioContext {
  state: string
  currentTime: number
  destination: object
  sources: FakeSource[]
  resume: Mock
  addEventListener (type: string, fn: () => void): void
  /** Put it in a state, as the browser does, and say so. */
  turn (state: string): void
  decodeAudioData (data: unknown): Promise<{ decoded: unknown, duration: number }>
  createGain (): FakeGain
  createBufferSource (): FakeSource
  createStereoPanner?: () => FakePanner
}

// A media element the spec looks at; the manager sets its loop and volume
interface FakeElement {
  src?: string
  play (): Promise<void>
  pause (): void
  loop?: boolean
  volume?: number
}

// A minimal stand-in for the Web Audio API
function fakeContext (): FakeAudioContext {
  var changed: Array<() => void> = []
  var ctx: FakeAudioContext = {
    addEventListener: (type, fn) => { if (type === 'statechange') changed.push(fn) },
    turn: (state) => { ctx.state = state; changed.forEach((fn) => fn()) },
    state: 'running',
    currentTime: 0,
    destination: {},
    sources: [],
    resume: vi.fn(),
    decodeAudioData: (data: unknown) => Promise.resolve({ decoded: data, duration: 10 }),
    createGain: () => {
      var gain: FakeGain = { gain: { value: 1, setTargetAtTime: vi.fn() } }
      gain.connect = (next: unknown) => next
      return gain
    },
    createBufferSource: () => {
      var source = stub<FakeSource>({
        playbackRate: { value: 1 },
        connect: (next: unknown) => next,
        start: vi.fn(),
        stop: vi.fn().mockImplementation(() => source.onended && source.onended())
      })
      ctx.sources.push(source)
      return source
    }
  }
  return ctx
}

describe('SoundManager', () => {
  var ctx: FakeAudioContext, sounds: SoundManager
  beforeEach(() => {
    ctx = fakeContext()
    Object.assign(globalThis, { fetch: vi.fn().mockImplementation((url: string) => Promise.resolve({ ok: !url.includes('missing'), arrayBuffer: () => Promise.resolve(url) })) })
    sounds = new SoundManager({ base: 'snd/', context: stub<AudioContext>(ctx) })
  })

  afterEach(() => { delete (globalThis as Partial<typeof globalThis>).fetch })

  it('should load each sound once, with the base prefixed', async () => {
    await sounds.load('a.wav')
    await sounds.load('a.wav')
    expect(global.fetch).toHaveBeenCalledTimes(1)
    expect(global.fetch).toHaveBeenCalledWith('snd/a.wav')
  })

  it('should resolve null for a missing sound', async () => {
    expect(await sounds.load('missing.wav')).toBeNull()
  })

  it('should resume a suspended context', () => {
    ctx.state = 'suspended'
    sounds.resume()
    expect(ctx.resume).toHaveBeenCalled()
  })

  it('should play effects and resolve when they end', async () => {
    var played = sounds.playEffect('a.wav', { volume: 0.5 })
    await sounds.load('a.wav')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(ctx.sources.length).toEqual(1)
    expect(sounds.effectPlaying).toBe(true)
    ctx.sources[0].onended()
    await played
    expect(sounds.effectPlaying).toBe(false)
  })

  it('should play at a given rate, and change the rate while playing', async () => {
    var handle = sounds.play('a.wav', { rate: 0.5 })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(ctx.sources[0].playbackRate.value).toEqual(0.5)
    handle.rate = 2
    expect(handle.rate).toEqual(2)
    expect(ctx.sources[0].playbackRate.value).toEqual(2)
  })

  it('should let effects overlap by default', async () => {
    sounds.playEffect('a.wav')
    sounds.playEffect('b.wav')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(ctx.sources.length).toEqual(2)
    expect(ctx.sources[0].stop).not.toHaveBeenCalled()
  })

  it('should stop the previous effect when effects are exclusive', async () => {
    sounds = new SoundManager({ context: stub<AudioContext>(ctx), exclusiveEffects: true })
    sounds.playEffect('a.wav')
    await new Promise((resolve) => setTimeout(resolve, 0))
    sounds.playEffect('b.wav')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(ctx.sources[0].stop).toHaveBeenCalled()
    expect(ctx.sources.length).toEqual(2)
  })

  it('should keep the background playing and only change volume when the same sound is asked for', async () => {
    await sounds.playBackground('wind.wav', { volume: 0.5 })
    expect(ctx.sources.length).toEqual(1)
    await sounds.playBackground('wind.wav', { volume: 0.2 })
    expect(ctx.sources.length).toEqual(1)
    expect(sounds.background).toEqual('wind.wav')
  })

  it('should replace the background with a different sound', async () => {
    vi.useFakeTimers()
    await sounds.playBackground('wind.wav')
    await sounds.playBackground('sea.wav')
    vi.advanceTimersByTime(600)
    expect(ctx.sources[0].stop).toHaveBeenCalled()
    expect(sounds.background).toEqual('sea.wav')
    vi.useRealTimers()
  })

  it('should stop the background', () => {
    sounds.playBackground('wind.wav')
    sounds.stopBackground()
    expect(sounds.background).toBeNull()
  })

  it('should resolve waitEffect immediately with no effects', async () => {
    await sounds.waitEffect()
  })

  it('should mute and set the volume of everything through one gain', () => {
    sounds.volume = 0.5
    expect(sounds._master.gain.value).toEqual(0.5)
    sounds.muted = true
    expect(sounds._master.gain.value).toEqual(0)
    sounds.muted = false
    expect(sounds._master.gain.value).toEqual(0.5)
  })

  it('should stream music from a media element, replacing what is playing', () => {
    var elements: FakeElement[] = []
    var music = new SoundManager({
      base: 'music/',
      context: stub<AudioContext>(ctx),
      createMusic: (src: string) => {
        var el: FakeElement = { src, play: vi.fn().mockReturnValue(Promise.resolve()), pause: vi.fn() }
        elements.push(el)
        return stub<HTMLAudioElement>(el)
      }
    })
    music.playMusic('theme.mp3', { volume: 0.6 })
    expect(elements[0].src).toEqual('music/theme.mp3')
    expect(elements[0].loop).toBe(true)
    expect(elements[0].volume).toBeCloseTo(0.6)
    expect(music.music).toEqual('theme.mp3')
    music.playMusic('battle.mp3', { loop: false })
    expect(elements[0].pause).toHaveBeenCalled()
    expect(elements[1].loop).toBe(false)
    music.muted = true
    expect(elements[1].volume).toEqual(0)
    music.stopMusic()
    expect(music.music).toBeNull()
  })

  describe('streamed music and the context', () => {
    // A media element that keeps whether it plays
    var element: { paused: boolean, play (): Promise<void>, pause (): void }
    beforeEach(() => {
      sounds = new SoundManager({
        context: stub<AudioContext>(ctx),
        createMusic: () => {
          var made: typeof element = element = { paused: true, play: () => { made.paused = false; return Promise.resolve() }, pause: () => { made.paused = true } }
          return stub<HTMLAudioElement>(made)
        }
      })
    })

    it('should stop the music with the context, and start it again', () => {
      sounds.playMusic('theme.mp3')
      ctx.turn('suspended')
      expect(element.paused).toBe(true)
      expect(sounds.music).toEqual('theme.mp3')
      ctx.turn('running')
      expect(element.paused).toBe(false)
    })

    it('should leave music the game has paused, and music stopped meanwhile', () => {
      sounds.playMusic('theme.mp3')
      element.pause()
      ctx.turn('suspended')
      ctx.turn('running')
      expect(element.paused).toBe(true)

      sounds.playMusic('battle.mp3')
      ctx.turn('suspended')
      sounds.stopMusic()
      ctx.turn('running')
      expect(element.paused).toBe(true)
    })

    it('should keep music asked for meanwhile until the context runs', () => {
      ctx.turn('suspended')
      sounds.playMusic('theme.mp3')
      expect(element.paused).toBe(true)
      ctx.turn('running')
      expect(element.paused).toBe(false)
    })
  })

  it('should preload several sounds', async () => {
    await sounds.preload(['a.wav', 'b.wav'])
    expect(global.fetch).toHaveBeenCalledTimes(2)
  })

  describe('play', () => {
    var settle = () => new Promise((resolve) => setTimeout(resolve, 0))

    it('should start every layer together once all have loaded, looping as asked', async () => {
      var h = sounds.play(['a.ogg', { src: 'b.ogg', loop: true }], { channel: 'music' })
      expect(h.playing).toBe(true)
      expect(ctx.sources.length).toEqual(0)
      await settle()
      expect(ctx.sources.length).toEqual(2)
      expect(ctx.sources.map((n) => n.loop)).toEqual([false, true])
      var when = ctx.sources[0].start.mock.calls[0][0]
      expect(ctx.sources[1].start.mock.calls[0][0]).toEqual(when)
    })

    it('should end when every layer has ended', async () => {
      var h = sounds.play(['a.ogg', 'b.ogg'])
      await settle()
      ctx.sources[0].onended()
      expect(h.playing).toBe(true)
      ctx.sources[1].onended()
      expect(h.playing).toBe(false)
      await h.ended
    })

    it('should not start if stopped while loading', async () => {
      var h = sounds.play('a.ogg')
      h.stop()
      expect(h.playing).toBe(false)
      await settle()
      expect(ctx.sources.length).toEqual(0)
    })

    it('should seek by restarting layers, wrapping looping ones and silencing others past their end', async () => {
      var h = sounds.play(['a.ogg', { src: 'b.ogg', loop: true }])
      await settle()
      var old = ctx.sources.slice()
      h.seek(12)
      expect(old[0].stop).toHaveBeenCalled()
      expect(old[1].stop).toHaveBeenCalled()
      expect(h.playing).toBe(true)
      var fresh = ctx.sources.slice(2)
      expect(fresh.length).toEqual(1)
      expect(fresh[0].loop).toBe(true)
      expect(fresh[0].start.mock.calls[0][1]).toEqual(2)
    })

    it('should loop over a region, and wrap a seek within it', async () => {
      var h = sounds.play('a.ogg', { loop: true, loopStart: 4, loopEnd: 8 })
      await settle()
      expect([ctx.sources[0].loopStart, ctx.sources[0].loopEnd]).toEqual([4, 8])
      h.seek(13)
      expect(ctx.sources[1].start.mock.calls[0][1]).toEqual(5)
      var own = sounds.play([{ src: 'b.ogg', loop: true, loopStart: 1 }])
      await settle()
      expect(ctx.sources[2].loopStart).toEqual(1)
      expect(ctx.sources[2].loopEnd).toBeUndefined()
      own.stop()
    })

    it('should apply a seek made before loading, and an offset', async () => {
      var h = sounds.play('a.ogg', { offset: 3 })
      h.seek(4)
      await settle()
      expect(ctx.sources[0].start.mock.calls[0][1]).toEqual(4)
      sounds.play('b.ogg', { offset: 3 })
      await settle()
      expect(ctx.sources[1].start.mock.calls[0][1]).toEqual(3)
    })

    it('should play only a duration from its offset, one sound out of many, and keep its end through a seek', async () => {
      var h = sounds.play('all.ogg', { offset: 3, duration: 1.5 })
      await settle()
      expect(ctx.sources[0].start.mock.calls[0].slice(1)).toEqual([3, 1.5])
      h.seek(4)
      expect(ctx.sources[1].start.mock.calls[0].slice(1)).toEqual([4, 0.5])
      h.seek(5)
      expect(ctx.sources.length).toEqual(2)
      expect(h.playing).toBe(false)
    })

    it('should set its own volume and its channel', async () => {
      var h = sounds.play('a.ogg', { volume: 0.25 })
      expect(h.volume).toEqual(0.25)
      h.volume = 0.5
      expect(h.volume).toEqual(0.5)
      expect(() => sounds.play('a.ogg', { channel: 'nope' })).toThrow(/no such channel/)
    })
  })

  describe('channels', () => {
    it('should keep a volume per channel', () => {
      expect(sounds.channelVolume('music')).toEqual(1)
      sounds.setChannelVolume('voice', 0.3)
      expect(sounds.channelVolume('voice')).toEqual(0.3)
      expect(() => sounds.channelVolume('x')).toThrow(/no such channel/)
    })

    it('should scale streamed music by the music channel', () => {
      var element: FakeElement = { play: () => Promise.resolve(), pause: () => {} }
      sounds = new SoundManager({ context: stub<AudioContext>(ctx), createMusic: () => stub<HTMLAudioElement>(element) })
      sounds.playMusic('m.ogg', { volume: 0.5 })
      sounds.setChannelVolume('music', 0.5)
      expect(element.volume).toEqual(0.25)
    })
  })

  describe('voice', () => {
    it('should speak one line at a time and count loading as speaking', async () => {
      var first = sounds.playVoice('one.ogg')
      expect(sounds.voicePlaying).toBe(true)
      var second = sounds.playVoice('two.ogg')
      expect(first.playing).toBe(false)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(ctx.sources.length).toEqual(1)
      ctx.sources[0].onended()
      expect(second.playing).toBe(false)
      expect(sounds.voicePlaying).toBe(false)
      sounds.playVoice('three.ogg')
      sounds.stopVoice()
      expect(sounds.voicePlaying).toBe(false)
    })
  })
})

describe('SoundManager positional sound', () => {
  it('should pan a sound through a stereo panner when asked, and not otherwise', () => {
    var ctx = fakeContext()
    var panners: FakePanner[] = []
    ctx.createStereoPanner = () => { var p: FakePanner = { pan: { value: 0 }, connect: (next: unknown) => next }; panners.push(p); return p }
    var sounds = new SoundManager({ context: stub<AudioContext>(ctx) })
    vi.spyOn(sounds, 'load').mockReturnValue(new Promise(() => {}))
    sounds.play('a.wav', { pan: 0.5 })
    expect(panners.length).toEqual(1)
    expect(panners[0].pan.value).toEqual(0.5)
    sounds.play('a.wav', { pan: 3 })
    expect(panners[1].pan.value).toEqual(1)
    sounds.play('a.wav')
    expect(panners.length).toEqual(2)
  })

  it('should give the volume and side of a sound at a place', () => {
    var listener = { x: 0, y: 0, ang: 0 }
    expect(SoundManager.positional(listener, { x: 500, y: 0 }, { range: 1000 })).toEqual({ volume: 0.5, pan: 0 })
    var right = SoundManager.positional(listener, { x: 0, y: 100 }, { range: 1000 })
    expect(right.pan).toBeCloseTo(1)
    expect(right.volume).toBeCloseTo(0.9)
    expect(SoundManager.positional(listener, { x: 0, y: -100 }, { range: 1000 }).pan).toBeCloseTo(-1)
    expect(SoundManager.positional(listener, { x: 0, y: -100 }, { range: 1000, mirror: true }).pan).toBeCloseTo(1)
    expect(SoundManager.positional({ x: 0, y: 0, ang: Math.PI / 2 }, { x: 0, y: 100 }).pan).toBeCloseTo(0)
    expect(SoundManager.positional(listener, { x: 5000, y: 0 }, { range: 1000 }).volume).toEqual(0)
    expect(SoundManager.positional(listener, { x: 0, y: 0 }).pan).toEqual(0)
  })
})

describe('SoundManager handle elapsed', () => {
  it('should count seconds into the sound from where it was started or sought', async () => {
    const ctx = fakeContext()
    const sounds = new SoundManager({ context: stub<AudioContext>(ctx) })
    vi.spyOn(sounds, 'load').mockReturnValue(Promise.resolve(stub<AudioBuffer>({ duration: 10 })))
    const h = sounds.play('a.wav', { offset: 2 })
    expect(h.elapsed).toBe(0)
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    ctx.currentTime += 1.02
    expect(h.elapsed).toBeCloseTo(3, 5)
    ctx.currentTime = 5
    h.seek(1)
    ctx.currentTime += 0.52
    expect(h.elapsed).toBeCloseTo(1.5, 5)
  })
})
