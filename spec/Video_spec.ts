import { describe, it, expect, vi } from 'vitest'
import Video from '../lib/Video.ts'
import ContextMock2D from './mocks/ContextMock2D.ts'
import { stub } from './helpers/spies.ts'
import type { Mock } from 'vitest'

// The video element the spec hands a Video: what it reads, its stubbed play and pause, and what the Video sets
interface FakeVideo {
  currentTime: number
  readyState: number
  videoWidth: number
  videoHeight: number
  duration: number
  play: Mock<() => Promise<void>>
  pause: Mock<() => void>
  src: string
  muted: boolean
  loop: boolean
  onended: () => void
}

function fakeElement (): FakeVideo {
  return stub<FakeVideo>({
    currentTime: 0,
    readyState: 4,
    videoWidth: 320,
    videoHeight: 240,
    duration: 10,
    play: vi.fn<() => Promise<void>>().mockReturnValue(Promise.resolve()),
    pause: vi.fn()
  })
}

describe('Video', () => {
  it('should set up the element', () => {
    var el = fakeElement()
    new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el), muted: true, loop: true }) // eslint-disable-line no-new
    expect(el.src).toEqual('a.mp4')
    expect(el.muted).toBe(true)
    expect(el.loop).toBe(true)
  })

  it('should not loop the element itself when a range is set', () => {
    var el = fakeElement()
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el), loop: true, end: 2 })
    expect(v.element.loop).toBe(false)
  })

  it('should start at the start time and play', () => {
    var el = fakeElement()
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el), start: 3 })
    v.play()
    expect(el.currentTime).toEqual(3)
    expect(el.play).toHaveBeenCalled()
    expect(v.playing).toBe(true)
  })

  it('should finish when the movie ends', () => new Promise<void>((done) => {
    var el = fakeElement()
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el) })
    v.play().then(() => {
      expect(v.playing).toBe(false)
      done()
    })
    el.onended()
  }))

  it('should finish when stopped', () => new Promise<void>((done) => {
    var el = fakeElement()
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el) })
    v.play().then(() => {
      expect(el.pause).toHaveBeenCalled()
      done()
    })
    v.stop()
  }))

  it('should finish when play is refused', () => new Promise<void>((done) => {
    var el = fakeElement()
    el.play.mockReturnValue(Promise.reject(new Error('not allowed')))
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el) })
    v.play().then(() => done())
  }))

  it('should stop at the end of its range', () => {
    var el = fakeElement()
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el), start: 1, end: 2 })
    v.play()
    el.currentTime = 2.1
    v.update()
    expect(el.pause).toHaveBeenCalled()
    expect(v.playing).toBe(false)
  })

  it('should loop within its range', () => {
    var el = fakeElement()
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el), start: 1, end: 2, loop: true })
    v.play()
    el.currentTime = 2.1
    v.update()
    expect(el.currentTime).toEqual(1)
    expect(v.playing).toBe(true)
  })

  it('should step backwards when reversed, without calling play', () => {
    var el = fakeElement()
    var now = 1000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el), start: 5, end: 1, reverse: true })
    v.play()
    expect(el.play).not.toHaveBeenCalled()
    now = 2000
    v.update()
    expect(el.currentTime).toEqual(4)
    now = 6000
    v.update()
    expect(el.currentTime).toEqual(1)
    expect(v.playing).toBe(false)
  })

  it('should draw its frame at its position when ready', () => {
    var el = fakeElement()
    var context = new ContextMock2D()
    var v = new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el), x: 10, y: 20 })
    v.draw(stub<CanvasRenderingContext2D>(context))
    expect(context.translate).toHaveBeenCalledWith(10, 20)
    expect(context.drawImage).toHaveBeenCalledWith(el, 0, 0, 320, 240)
  })

  it('should not draw before a frame is available', () => {
    var el = fakeElement()
    el.readyState = 1
    var context = new ContextMock2D()
    new Video({ src: 'a.mp4', element: stub<HTMLVideoElement>(el) }).draw(stub<CanvasRenderingContext2D>(context))
    expect(context.drawImage).not.toHaveBeenCalled()
  })
})
