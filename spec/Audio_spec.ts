import { describe, it, expect, vi } from 'vitest'
import Audio from '../lib/Audio.ts'
import { stub } from './helpers/spies.ts'

describe('Audio', () => {
  it('should allow New', () => {
    var x1 = new Audio()
    var x2 = new Audio()

    expect(x1).not.toBe(x2)
  })

  describe('load', () => {
    it('should call createElement and appendChild and set options', () => {
      var ele: { appendChild: () => void, preload?: string, src?: string, type?: string } = { appendChild: () => {} }

      vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLElement>(ele))
      vi.spyOn(ele, 'appendChild').mockImplementation(() => {})
      var x1 = new Audio({
        src: 'SOURCE',
        type: 'TYPE',
        startTime: 'STARTTIME' as unknown as number,
        endTime: 'ENDTIME' as unknown as number,
        loop: true
      })

      x1.load()

      expect(document.createElement).toHaveBeenCalledWith('audio')
      expect(ele.appendChild).toHaveBeenCalledWith(ele)

      expect(x1.element).toBe(ele)
      expect(ele.preload).toEqual('auto')

      expect(ele.src).toEqual('SOURCE')
      expect(ele.type).toEqual('TYPE')

      expect(x1.startTime).toEqual('STARTTIME')
      expect(x1.endTime).toEqual('ENDTIME')
      expect(x1.loop).toBeTruthy()
    })

    // The audio element and its source, as plain objects whose handlers the specs call
    var elements = () => {
      var audio = { appendChild: () => {}, load: vi.fn(), oncanplaythrough: null as (() => void) | null }
      var source = { remove: vi.fn(), onerror: null as (() => void) | null }
      vi.spyOn(document, 'createElement').mockImplementation((tag: string) => stub<HTMLElement>(tag === 'audio' ? audio : source))
      return { audio, source }
    }

    it('should promise the audio, once it can play through', async () => {
      var { audio } = elements()
      var x1 = new Audio({ src: 'SOURCE' })
      var loading = x1.load()
      audio.oncanplaythrough!()

      expect(await loading).toBe(x1)
      expect(audio.oncanplaythrough).toBeNull()
    })

    it('should reject when its source fails to load', async () => {
      var { source } = elements()
      var loading = new Audio({ src: 'SOURCE' }).load()
      source.onerror!()

      await expect(loading).rejects.toThrow('Audio failed to load: SOURCE')
    })

    it('should stop loading when the signal aborts, and reject with its reason', async () => {
      var { audio, source } = elements()
      var control = new AbortController()
      var loading = new Audio({ src: 'SOURCE' }).load({ signal: control.signal })
      control.abort(new Error('changed my mind'))

      await expect(loading).rejects.toThrow('changed my mind')
      expect(source.remove).toHaveBeenCalled()
      expect(audio.load).toHaveBeenCalledTimes(2)
      expect(audio.oncanplaythrough).toBeNull()
    })
  })

  describe('play', () => {
    it('should ignore AbortError from an interrupted play() but report other errors', () => new Promise<void>((done) => {
      var x1 = new Audio({})
      var aborted = Promise.reject(Object.assign(new Error('interrupted'), { name: 'AbortError' }))
      var failed = Promise.reject(Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }))
      x1.element = stub<HTMLAudioElement>({ play: () => aborted })
      vi.spyOn(console, 'error').mockImplementation(() => {})

      x1.play()
      x1.element = stub<HTMLAudioElement>({ play: () => failed })
      x1.play()

      setTimeout(() => {
        expect(console.error).toHaveBeenCalledTimes(1)
        expect(vi.mocked(console.error).mock.calls[0][1].name).toEqual('NotAllowedError')
        done()
      }, 0)
    }))

    it('should call play on element', () => {
      var ele = { play: () => {} }
      vi.spyOn(ele, 'play').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.play()

      expect(ele.play).toHaveBeenCalledWith()
    })
  })

  describe('playRange', () => {
    it('should set properties and call play on element', () => {
      var ele = { play: () => {} }
      vi.spyOn(ele, 'play').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.playRange('STARTTIME' as unknown as number, 'ENDTIME' as unknown as number, false)

      expect(ele.play).toHaveBeenCalledWith()
      expect(x1.startTime).toEqual('STARTTIME')
      expect(x1.endTime).toEqual('ENDTIME')
      expect(x1.loop).toBeFalsy()
    })

    it('should use existing properties call play on element', () => {
      var ele = { play: () => {} }
      vi.spyOn(ele, 'play').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.playRange(null, null, true)

      expect(ele.play).toHaveBeenCalledWith()
      expect(x1.startTime).toBeUndefined()
      expect(x1.endTime).toBeUndefined()
      expect(x1.loop).toBeTruthy()
    })

    it('should call play on element when called with defaults', () => {
      var ele = { play: () => {} }
      vi.spyOn(ele, 'play').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.playRange()

      expect(ele.play).toHaveBeenCalledWith()
    })
  })

  describe('pause', () => {
    it('should call pause on element', () => {
      var ele = { pause: () => {} }
      vi.spyOn(ele, 'pause').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.pause()

      expect(ele.pause).toHaveBeenCalledWith()
    })
  })

  describe('stop', () => {
    it('should reset currentTime and call pause on element', () => {
      var ele: { pause: () => void, currentTime?: number } = { pause: () => {} }
      vi.spyOn(ele, 'pause').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.stop()

      expect(ele.pause).toHaveBeenCalledWith()
      expect(ele.currentTime).toEqual(0)
    })
  })

  describe('hold and release', () => {
    var held = (paused: boolean) => {
      var element = { paused, currentTime: 5, play: () => { element.paused = false }, pause: () => { element.paused = true } }
      var audio = new Audio()
      audio.element = stub<HTMLAudioElement>(element)
      audio.hold()
      expect(element.paused).toBe(true)
      return { audio, element }
    }

    it('should go on after it if it was playing, however often it was held', () => {
      var { audio, element } = held(false)
      audio.hold()
      audio.release()
      expect(element.paused).toBe(false)
      expect(element.currentTime).toBe(5)
    })

    it('should stay silent after it if it was not playing', () => {
      var { audio, element } = held(true)
      audio.release()
      expect(element.paused).toBe(true)
    })

    it('should keep what it is told meanwhile for the release', () => {
      var started = held(true)
      started.audio.play()
      expect(started.element.paused).toBe(true)
      started.audio.release()
      expect(started.element.paused).toBe(false)

      for (var order of ['pause', 'stop'] as const) {
        var ended = held(false)
        ended.audio[order]()
        ended.audio.release()
        expect(ended.element.paused).toBe(true)
      }
    })

    it('should hold one that is not loaded yet', () => {
      var audio = new Audio()
      audio.hold()
      audio.release()
      expect(audio.element).toBeUndefined()
    })
  })

  describe('fadeIn', () => {
    it('should set volume and call play on element, then call _fade', () => {
      var ele: { play: () => void, volume?: number } = { play: () => {} }
      vi.spyOn(ele, 'play').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      vi.spyOn(x1, '_fade').mockImplementation(function (v, d, c) { c!() })

      x1.fadeIn()

      expect(ele.play).toHaveBeenCalledWith()
      expect(ele.volume).toEqual(0)

      expect(x1._fade).toHaveBeenCalledWith(1, 1000, expect.any(Function))
    })

    it('should call supplied callback ', () => {
      var ele = { play: () => {} }
      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)

      var cb = { cb: () => {} }
      vi.spyOn(cb, 'cb').mockImplementation(() => {})

      vi.spyOn(x1, '_fade').mockImplementation(function (v, d, c) { c!() })

      x1.fadeIn(200, cb.cb)

      expect(cb.cb).toHaveBeenCalledWith(null, x1)
    })
  })

  describe('fadeOut', () => {
    it('should set volume and call play on element, then call _fade', () => {
      var x1 = new Audio()
      vi.spyOn(x1, '_fade').mockImplementation(() => {})

      x1.fadeOut()

      expect(x1._fade).toHaveBeenCalledWith(0, 1000, expect.any(Function))
    })

    it('should call _fade and pause', () => {
      var x1 = new Audio()
      vi.spyOn(x1, '_fade').mockImplementation(function (v, d, c) { c!() })
      vi.spyOn(x1, 'pause').mockImplementation(() => {})

      x1.fadeOut()

      expect(x1._fade).toHaveBeenCalledWith(0, 1000, expect.any(Function))
      expect(x1.pause).toHaveBeenCalledWith()
    })

    it('should call _fade and pause and callback', () => {
      var x1 = new Audio()
      vi.spyOn(x1, '_fade').mockImplementation(function (v, d, c) { c!() })
      vi.spyOn(x1, 'pause').mockImplementation(() => {})

      var cb = { cb: () => {} }
      vi.spyOn(cb, 'cb').mockImplementation(() => {})

      x1.fadeOut(500, cb.cb)

      expect(x1._fade).toHaveBeenCalledWith(0, 500, expect.any(Function))
      expect(x1.pause).toHaveBeenCalledWith()
    })
  })

  describe('_fade', () => {
    it('should call setTimeout with fn', () => {
      var callback = { cb: () => {} }; var fn!: () => void
      var ele = { pause: () => {}, duration: 3 }
      vi.spyOn(callback, 'cb').mockImplementation(() => {})
      vi.spyOn(global, 'setTimeout').mockImplementation(((f: () => void) => { fn = f }) as never)

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)

      x1._fade(1, 1000, callback.cb)
      expect(global.setTimeout).toHaveBeenCalledWith(expect.any(Function), 10)

      fn()
    })

    it('should call clearTimeout if _fadeTimeout is already set', () => {
      var callback = { cb: () => {} }; var fn!: () => void
      var ele = { pause: () => {}, duration: 3 }
      vi.spyOn(callback, 'cb').mockImplementation(() => {})
      vi.spyOn(global, 'clearTimeout').mockImplementation(() => {})

      var x1 = new Audio(); var ftf = () => {}
      x1._fadeTimeout = stub<ReturnType<typeof setTimeout>>(ftf)
      x1.element = stub<HTMLAudioElement>(ele)

      x1._fade(1, 1000, callback.cb)
      expect(global.clearTimeout).toHaveBeenCalledWith(ftf)
    })

    it('should call callback if value is reached by increasing', () => {
      var callback = { cb: () => {} }; var fn!: () => void
      var ele = { pause: () => {}, duration: 3, volume: 1 }
      vi.spyOn(callback, 'cb').mockImplementation(() => {})
      vi.spyOn(global, 'setTimeout').mockImplementation(((f: () => void) => { fn = f }) as never)

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)

      x1._fade(2, 1000, callback.cb)

      ele.volume = 2
      fn()

      expect(callback.cb).toHaveBeenCalled()
    })

    it('should call callback if value is reached by deceasing', () => {
      var callback = { cb: () => {} }; var fn!: () => void
      var ele = { pause: () => {}, duration: 3, volume: 2 }
      vi.spyOn(callback, 'cb').mockImplementation(() => {})
      vi.spyOn(global, 'setTimeout').mockImplementation(((f: () => void) => { fn = f }) as never)

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)

      x1._fade(1, 1000, callback.cb)

      ele.volume = 1
      fn()

      expect(callback.cb).toHaveBeenCalled()
    })

    it('should not call callback if value is reached and callback is undefined', () => {
      var ele = { pause: () => {}, duration: 3, volume: 2 }
      var fn!: () => void
      vi.spyOn(global, 'setTimeout').mockImplementation(((f: () => void) => { fn = f }) as never)

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)

      x1._fade(1, 1000, null as unknown as undefined)

      ele.volume = 1
      fn()

      expect(x1._fadeTimeout).toBeUndefined()
    })
  })

  describe('_onloadedmetadata', () => {
    it('should set duration from element', () => {
      var ele = { pause: () => {}, duration: 3 }

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.endTime = 2000

      x1._onloadedmetadata()

      expect(x1.duration).toEqual(3000)
      expect(x1.endTime).toEqual(2000)
    })

    it('should set duration and endTime from element if endTime not set', () => {
      var ele = { pause: () => {}, duration: 3 }

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)

      x1._onloadedmetadata()

      expect(x1.duration).toEqual(3000)
      expect(x1.endTime).toEqual(3000)
    })
  })

  describe('_ontimeupdate', () => {
    it('should call pause if element currentTime is greater than endTime and not looped', () => {
      var ele = { pause: () => {}, currentTime: 3 }
      vi.spyOn(ele, 'pause').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.endTime = 3000

      x1._ontimeupdate()

      expect(ele.pause).toHaveBeenCalledWith()
    })

    it('should not call pause and reset currentTime if element currentTime is greater than endTime and loop', () => {
      var ele = { pause: () => {}, currentTime: 3 }
      vi.spyOn(ele, 'pause').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.startTime = 1500
      x1.endTime = 3000
      x1.loop = true

      x1._ontimeupdate()

      expect(ele.pause).not.toHaveBeenCalledWith()
      expect(ele.currentTime).toEqual(1.5)
    })

    it('should loop to the beginning when no startTime is set', () => {
      var ele = { pause: () => {}, currentTime: 3 }

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.endTime = 3000
      x1.loop = true

      x1._ontimeupdate()

      expect(ele.currentTime).toEqual(0)
    })

    it('should do nothing if currentTime is not greater than endTime and loop', () => {
      var ele = { pause: () => {}, currentTime: 2 }
      vi.spyOn(ele, 'pause').mockImplementation(() => {})

      var x1 = new Audio()
      x1.element = stub<HTMLAudioElement>(ele)
      x1.startTime = 1500
      x1.endTime = 3000
      x1.loop = true

      x1._ontimeupdate()

      expect(ele.pause).not.toHaveBeenCalledWith()
      expect(ele.currentTime).toEqual(2)
    })
  })
})
