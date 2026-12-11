import { describe, it, expect, vi } from 'vitest'
import { spyObject, stub } from './helpers/spies.ts'
import StartScreen from '../lib/StartScreen.ts'
import type { StartScreenLayout } from '../lib/StartScreen.ts'
import type { Rect } from '../lib/types.ts'
import TenkaiLogo from '../lib/TenkaiLogo.ts'

describe('StartScreen', () => {
  var context = () => {
    var c = spyObject('context', ['save', 'restore', 'fillRect', 'fillText', 'drawImage', 'setTransform', 'measureText'])
    c.measureText.mockReturnValue({ width: 10 })
    return c
  }
  type Listener = (e: object) => void
  interface Target {
    listeners: Record<string, Listener>
    addEventListener: (type: string, fn: Listener) => void
    removeEventListener: (type: string) => void
  }
  interface Overlay extends Target {
    style: Record<string, string>
    getContext: () => unknown
    parentNode?: object | null
    width?: number
    height?: number
  }
  // A layout the spec knows has its cover
  type Covered = StartScreenLayout & { cover: Rect }
  type PageWindow = Window & typeof globalThis
  var target = (): Target => {
    var listeners: Record<string, Listener> = {}
    return {
      listeners,
      addEventListener: (type, fn) => { listeners[type] = fn },
      removeEventListener: (type) => { delete listeners[type] }
    }
  }

  it('should put the year and publisher under the title, and Tenkai\'s logo in the corner by default', () => {
    var s = new StartScreen({ title: 'WRECKERS', publisher: 'Audiogenic Software', year: 1991 })
    expect(s.subtitle).toEqual('1991  Audiogenic Software')
    expect(s.logo).toBe(TenkaiLogo)
    expect(new StartScreen({ subtitle: 'Mine', year: 1991 }).subtitle).toEqual('Mine')
    expect(new StartScreen({ logo: null }).logo).toBe(null)
  })

  it('should size everything from the shorter side', () => {
    var s = new StartScreen({ logo: stub<HTMLImageElement>({ complete: true, naturalWidth: 300, naturalHeight: 200 }) })
    s._logoImage = s.logo as HTMLImageElement
    var wide = s.layout(1200, 600)
    var tall = s.layout(600, 1200)
    expect(wide.title.size).toEqual(50)
    expect(tall.title.size).toEqual(50)
    expect(wide.prompt.y).toBeGreaterThan(wide.title.y)
    // A seventh of 600 high, 3:2, in the bottom right corner with a 15-pixel margin
    expect(wide.logo).toEqual({ x: 1200 - 129 - 15, y: 600 - 86 - 15, width: 129, height: 86 })
  })

  it('should put cover art above the title, centred with the lines under it', () => {
    var s = new StartScreen({ logo: null, cover: stub<HTMLImageElement>({ complete: true, naturalWidth: 400, naturalHeight: 400 }) })
    s._coverImage = s.cover as HTMLImageElement
    var plain = new StartScreen({ logo: null }).layout(1200, 600)
    var l = s.layout(1200, 600) as Covered
    // Half the shorter side, square, in the middle across
    expect(l.cover).toEqual({ x: 450, y: l.cover.y, width: 300, height: 300 })
    // Above the title, the title, subtitle and prompt moved down together
    expect(l.cover.y + l.cover.height).toBeLessThan(l.title.y - l.title.size / 2)
    expect(l.prompt.y - l.title.y).toEqual(plain.prompt.y - plain.title.y)
    // The whole of it centred: as much room above the cover as below the prompt
    var below = 600 - (l.prompt.y + l.prompt.size / 2)
    expect(Math.abs(l.cover.y - below)).toBeLessThan(2)
    var c = context()
    s.draw(stub<CanvasRenderingContext2D>(c), 1200, 600, 0)
    expect(c.drawImage).toHaveBeenCalledWith(s.cover, 450, l.cover.y, 300, 300)
  })

  it('should keep cover art within a narrow screen', () => {
    var s = new StartScreen({ logo: null, cover: stub<HTMLImageElement>({ complete: true, naturalWidth: 800, naturalHeight: 400 }) })
    s._coverImage = s.cover as HTMLImageElement
    var l = s.layout(300, 900) as Covered
    expect(l.cover.width).toBeLessThanOrEqual(300)
    expect(l.cover.x).toBeGreaterThanOrEqual(0)
  })

  it('should shrink a title too wide for the screen', () => {
    var s = new StartScreen({ title: 'A VERY LONG TITLE', logo: null })
    var c = context()
    // At 25 pixels (300 / 12) it would be 900 wide: shrunk to 90% of 400, 10 pixels
    c.measureText.mockReturnValue({ width: 900 })
    var fonts: Record<string, string> = {}
    var ctx = stub<CanvasRenderingContext2D>(c)
    c.fillText.mockImplementation((text) => { fonts[text as string] = ctx.font })
    s.draw(ctx, 400, 300, 0)
    expect(fonts['A VERY LONG TITLE']).toEqual('bold 10px sans-serif')
  })

  it('should draw on the game canvas when there is no page, and start on a key but not on Tab', () => {
    var c = context()
    var element = Object.assign(target(), { width: 320, height: 200, getContext: () => c })
    var win = target()
    var started = vi.fn()
    var s = new StartScreen({ title: 'Test', logo: null }).show({ element: stub<HTMLCanvasElement>(element), window: stub<PageWindow>(win), onStart: started })
    expect(c.fillText).toHaveBeenCalledWith('Test', 160, expect.any(Number))
    expect(c.fillText).toHaveBeenCalledWith('Click or press any key to start', 160, expect.any(Number))
    win.listeners.keydown({ type: 'keydown', key: 'Tab' })
    expect(started).not.toHaveBeenCalled()
    win.listeners.keydown({ type: 'keydown', key: 'Enter' })
    expect(started).toHaveBeenCalled()
    expect(s.showing).toBe(false)
    expect(win.listeners.keydown).toBeUndefined()
    expect(element.listeners.pointerdown).toBeUndefined()
  })

  it('should cover the window on a page of its own, at the screen\'s density, following its size', () => {
    var c = context()
    var overlay: Overlay = Object.assign(target(), { style: {}, getContext: () => c, parentNode: null })
    var body = { appendChild: (o: Overlay) => { o.parentNode = body }, removeChild: vi.fn() }
    var doc = { body, createElement: () => overlay }
    var frames: FrameRequestCallback[] = []
    var win = Object.assign(target(), {
      innerWidth: 800,
      innerHeight: 500,
      devicePixelRatio: 2,
      getComputedStyle: () => ({}),
      requestAnimationFrame: (f: FrameRequestCallback) => { frames.push(f); return frames.length },
      cancelAnimationFrame: () => {}
    })
    var element = Object.assign(target(), { width: 320, height: 200, getContext: () => context() })
    var started = vi.fn()
    new StartScreen({ title: 'Test', logo: null }).show({ element: stub<HTMLCanvasElement>(element), window: stub<PageWindow>(win), document: stub<Document>(doc), onStart: started })
    expect(overlay.width).toEqual(1600)
    expect(overlay.height).toEqual(1000)
    expect(overlay.style.width).toEqual('800px')
    expect(c.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
    expect(c.fillText).toHaveBeenCalledWith('Test', 400, expect.any(Number))
    // The window gets smaller: the next frame lays it out again
    win.innerWidth = 400
    win.innerHeight = 600
    ;(frames.pop() as FrameRequestCallback)(100)
    expect(overlay.width).toEqual(800)
    expect(c.fillText).toHaveBeenCalledWith('Test', 200, expect.any(Number))
    // A finger coming down does not start it, as it may not yet play sound
    overlay.listeners.pointerdown({ type: 'pointerdown', pointerType: 'touch' })
    overlay.listeners.pointerup({ type: 'pointerup', pointerType: 'mouse' })
    expect(started).not.toHaveBeenCalled()
    // A click on it starts the game and takes it away
    overlay.listeners.pointerdown({ type: 'pointerdown' })
    expect(started).toHaveBeenCalled()
    expect(body.removeChild).toHaveBeenCalledWith(overlay)
  })

  it('should start as a finger lifts', () => {
    var element = Object.assign(target(), { width: 320, height: 200, getContext: () => context() })
    var started = vi.fn()
    new StartScreen({ logo: null }).show({ element: stub<HTMLCanvasElement>(element), window: stub<PageWindow>(target()), onStart: started })
    element.listeners.pointerdown({ type: 'pointerdown', pointerType: 'touch' })
    expect(started).not.toHaveBeenCalled()
    element.listeners.pointerup({ type: 'pointerup', pointerType: 'touch' })
    expect(started).toHaveBeenCalled()
    expect(element.listeners.pointerup).toBeUndefined()
  })

  it('should cover only the game canvas when asked, where it shows in the window', () => {
    var c = context()
    var overlay: Overlay = Object.assign(target(), { style: {}, getContext: () => c })
    var doc = { body: { appendChild: () => {} }, createElement: () => overlay }
    var win = Object.assign(target(), { innerWidth: 1000, innerHeight: 700, getComputedStyle: () => ({}) })
    var element = Object.assign(target(), { width: 960, height: 600, getContext: () => context(), getBoundingClientRect: () => ({ left: 20, top: 50, right: 980, bottom: 650 }) })
    new StartScreen({ fit: 'canvas', logo: null }).show({ element: stub<HTMLCanvasElement>(element), window: stub<PageWindow>(win), document: stub<Document>(doc) })
    expect(overlay.style.left).toEqual('20px')
    expect(overlay.style.top).toEqual('50px')
    expect(overlay.width).toEqual(960)
    expect(overlay.height).toEqual(600)
  })
})
