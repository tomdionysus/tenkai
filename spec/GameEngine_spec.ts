import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { spyObject, addSpies, stub } from './helpers/spies.ts'
import type { Stub } from './helpers/spies.ts'
import path from 'path'
import { fileURLToPath } from 'url'

import GameEngine from '../lib/GameEngine.ts'
import Container from '../lib/Container.ts'
import Asset from '../lib/Asset.ts'
import Audio from '../lib/Audio.ts'
import Util from '../lib/Util.ts'
import Screen from '../lib/Screen.ts'
import type { GameEngineOptions, Place } from '../lib/GameEngine.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

type PageWindow = Window & typeof globalThis
type Listener = (e: unknown) => void
// What a stubbed setTimeout answers: nothing, as the stubs return
const noTimer = undefined as unknown as ReturnType<typeof setTimeout>
// A wheel event as the specs make it: stubbed calls and the fields they set
type FakeWheel = Record<'preventDefault' | 'stopPropagation', Stub> & { deltaX?: number, deltaY?: number, shiftKey?: boolean }

describe('GameEngine', () => {
  // The assets' decoding, which jsdom does not have
  beforeEach(() => { vi.stubGlobal('createImageBitmap', async () => ({ close () {} })) })

  it('should allow New', () => {
    var x1 = new GameEngine()
    var x2 = new GameEngine()

    expect(x1).not.toBe(x2)
  })

  it('should be a Container', () => {
    var x1 = new GameEngine()

    expect(x1 instanceof Container).toBe(true)
    expect(x1._scenes).toEqual({})
    expect(x1._entities).toEqual({})
  })

  it('should use option defaults', () => {
    var options = {
      targetId: 'targetId',
      fullscreen: 'fullscreen',
      showHUD: 'showHUD',
      scale: 'scale',
      x: 3,
      y: 4,
      maxScale: 5,
      minScale: 6,
      minX: 7,
      minY: 8,
      maxX: 9,
      maxY: 10,
      globalAlpha: 11,
      enableScroll: 'enableScroll',
      enableZoom: 'enableZoom'
    }

    var x1 = new GameEngine(stub<GameEngineOptions>(options))

    expect(x1.targetId).toEqual('targetId')
    expect(x1.fullscreen).toBeTruthy()
    expect(x1.showHUD).toBeTruthy()
    expect(x1.scale).toEqual('scale')
    expect(x1.x).toEqual(3)
    expect(x1.y).toEqual(4)
    expect(x1.maxScale).toEqual(5)
    expect(x1.minScale).toEqual(6)
    expect(x1.minX).toEqual(7)
    expect(x1.minY).toEqual(8)
    expect(x1.maxX).toEqual(9)
    expect(x1.maxY).toEqual(10)
    expect(x1.globalAlpha).toEqual(11)
    expect(x1.enableScroll).toBeTruthy()
    expect(x1.enableZoom).toBeTruthy()
  })

  it('should leave the wheel to the game unless asked to pan or zoom with it', () => {
    var x1 = new GameEngine()

    expect(x1.enableScroll).toBe(false)
    expect(x1.enableZoom).toBe(false)
  })

  describe('setGlobalAlpha', () => {
    it('should set globalAlpha', () => {
      var x1 = new GameEngine()

      x1.setGlobalAlpha(19)

      expect(x1.globalAlpha).toEqual(19)
    })
  })

  describe('_bindMouseWheel', () => {
    it('should bind to a real EventTarget without throwing', () => {
      var x1 = new GameEngine()
      x1.element = stub<HTMLCanvasElement>(new EventTarget())

      expect(() => x1._bindMouseWheel()).not.toThrow()
    })

    it('should use addEventListener if defined on element', () => {
      var x1 = new GameEngine({ enableScroll: false, enableZoom: false })
      var ele = spyObject(['addEventListener'])

      x1.element = stub<HTMLCanvasElement>(ele)

      x1._bindMouseWheel()

      expect(ele.addEventListener).toHaveBeenCalledWith('pointermove', expect.any(Function))
      expect(ele.addEventListener).toHaveBeenCalledWith('pointerdown', expect.any(Function))
      expect(ele.addEventListener).toHaveBeenCalledWith('pointerup', expect.any(Function))
    })

    it('should bind wheel if enableScroll and enableZoom are true', () => {
      var x1 = new GameEngine({ enableScroll: true, enableZoom: true })
      var ele = spyObject(['addEventListener'])

      x1.element = stub<HTMLCanvasElement>(ele)

      x1._bindMouseWheel()

      expect(ele.addEventListener).toHaveBeenCalledWith('wheel', expect.any(Function), { passive: false })
    })

    it('should pass the wheel to the game when it neither pans nor zooms, keeping the page still only while the game listens', () => {
      var x1 = new GameEngine({ enableScroll: false, enableZoom: false })
      var fns: Record<string, Listener> = {}
      var ele = spyObject(['addEventListener'])
      ele.addEventListener.mockImplementation((evt, f) => { fns[evt as string] = f as Listener })
      x1.element = stub<HTMLCanvasElement>(ele)
      vi.spyOn(x1, '_panZoom').mockImplementation(() => {})
      vi.spyOn(x1, 'emit').mockImplementation(() => {})
      x1._bindMouseWheel()
      expect(ele.addEventListener).toHaveBeenCalledWith('wheel', expect.any(Function), { passive: false })

      var e = { preventDefault: vi.fn() }
      fns.wheel(e)
      expect(e.preventDefault).not.toHaveBeenCalled()
      expect(x1.emit).not.toHaveBeenCalled()

      x1.addEventListener('wheel', () => {})
      fns.wheel(e)
      expect(e.preventDefault).toHaveBeenCalled()
      expect(x1.emit).toHaveBeenCalledWith('wheel', e)
      expect(x1._panZoom).not.toHaveBeenCalled()
    })

    it('should call correct ongoing functions on events', () => {
      var x1 = new GameEngine({ enableScroll: true, enableZoom: true })
      var fns: Record<string, Listener> = {}
      var ele = spyObject(['addEventListener'])
      ele.addEventListener.mockImplementation((evt, f) => { fns[evt as string] = f as Listener })
      x1.element = stub<HTMLCanvasElement>(ele)

      vi.spyOn(x1, '_panZoom').mockImplementation(() => {})
      vi.spyOn(x1, '_move').mockImplementation(() => {})
      vi.spyOn(x1, 'emit').mockImplementation(() => {})

      x1._bindMouseWheel()

      for (var i in fns) { fns[i]('ONE') }

      expect(x1._panZoom).toHaveBeenCalledWith('ONE')
      expect(x1._move).toHaveBeenCalledWith('ONE')
      expect(x1.emit).toHaveBeenCalledWith('mousedown', 'ONE')
      expect(x1.emit).toHaveBeenCalledWith('mouseup', 'ONE')
    })
  })

  describe('init', () => {
    it('should do nothing without an assembly, and start the one it has', async () => {
      expect(new GameEngine().init()).toBeUndefined()

      var assembly = { start: vi.fn(async () => ({})) }
      var x1 = new GameEngine(stub<GameEngineOptions>({ assembly }))
      await x1.init()

      expect(assembly.start).toHaveBeenCalledWith(x1)
    })
  })

  describe('beforeDraw', () => {
    it('should run the steps the time holds, then frame with the time since the last frame, then draw', () => {
      var x1 = new GameEngine()
      x1.running = false
      x1.element = stub<HTMLCanvasElement>({ getContext: () => ({ setTransform: () => {} }) })
      var order: string[] = []
      vi.spyOn(x1, 'step').mockImplementation(() => order.push('step'))
      vi.spyOn(x1, 'beforeDraw').mockImplementation((dt) => order.push('frame ' + dt.toFixed(2)))
      vi.spyOn(x1, 'draw').mockImplementation(() => order.push('draw'))
      vi.useFakeTimers()
      vi.setSystemTime(new Date(1000))
      x1._tick()
      vi.setSystemTime(new Date(1050))
      x1._tick()
      vi.useRealTimers()
      expect(order.slice(0, 2)).toEqual(['frame 0.00', 'draw'])
      expect(order.slice(2)).toEqual(['step', 'step', 'step', 'frame 0.05', 'draw'])
    })

    it('should give the mode\'s beforeDraw the time by default', () => {
      var x1 = new GameEngine()
      var mode = { beforeDraw: vi.fn() }
      x1.setMode(mode)
      x1.beforeDraw(0.02)
      expect(mode.beforeDraw).toHaveBeenCalledWith(0.02)
    })
  })

  describe('stop', () => {
    it('should set running to false', () => {
      var x1 = new GameEngine()

      x1.running = true
      x1.stop()

      expect(x1.running).toBeFalsy()
    })
  })

  describe('addAsset', () => {
    it('should set asset name and src', () => {
      var x1 = new GameEngine()

      x1.addAsset('asset', 'source')

      expect(x1._assetDefs.asset).toEqual({ src: 'source' })
    })

    it('should have the asset decoded unless told not to', async () => {
      var x1 = new GameEngine()
      vi.spyOn(Asset.prototype, 'load').mockImplementation(async function (this: Asset) { return this })

      x1.addAsset('drawn', 'a.png')
      x1.addAsset('texture', 'b.png', { decode: false })
      await x1.loadAssets()

      expect(x1.getAsset('drawn').decode).toBe(true)
      expect(x1.getAsset('texture').decode).toBe(false)
    })
  })

  describe('getAsset', () => {
    it('should return asset with name', () => {
      var x1 = new GameEngine()

      x1.assets = {}
      x1.assets.asset = 'source' as unknown as Asset

      expect(x1.getAsset('asset')).toEqual('source')
    })

    it('should throw if asset not found', () => {
      var x1 = new GameEngine()

      x1.assets = {}
      x1.assets.asset = 'source' as unknown as Asset

      expect(() => { x1.getAsset('asset2') }).toThrow('Asset not found: asset2')
    })
  })

  describe('addAudio', () => {
    it('should set audio name, type and src', () => {
      var x1 = new GameEngine()

      x1.addAudio('audio', 'source', 'type')

      expect(x1._audioDefs.audio).toEqual({ src: 'source', type: 'type' })
    })
  })

  describe('getAudio', () => {
    it('should return audio with name', () => {
      var x1 = new GameEngine()

      x1.audio = {}
      x1.audio.audio = 'source' as unknown as Audio

      expect(x1.getAudio('audio')).toEqual('source')
    })

    it('should throw if audio not found', () => {
      var x1 = new GameEngine()

      x1.audio = {}
      x1.audio.audio = 'source' as unknown as Audio

      expect(() => { x1.getAudio('audio2') }).toThrow('Audio not found: audio2')
    })
  })

  describe('recomputeFullScreen', () => {
    it('should reset width and height from element, redraw and trigger resize', () => {
      var x1 = new GameEngine()

      vi.spyOn(x1, 'emit').mockImplementation(() => {})

      x1.window = stub<PageWindow>({ innerWidth: 789, innerHeight: 1112 })
      x1.element = stub<HTMLCanvasElement>({ width: 123, height: 456 })
      x1.scale = 3

      x1.recomputeFullScreen()

      expect(x1.width).toEqual(263)
      expect(x1.height).toEqual(371)

      expect(x1.emit).toHaveBeenCalledWith('resize')
    })

    it('should fit a block whole and centred at the largest whole scale, at most maxScale', () => {
      var x1 = new GameEngine({ block: { width: 320, height: 200 }, maxScale: 3 })
      vi.spyOn(x1, 'emit').mockImplementation(() => {})
      x1.element = stub<HTMLCanvasElement>({})
      x1.window = stub<PageWindow>({ innerWidth: 1600, innerHeight: 1000 })
      x1.recomputeFullScreen()
      expect([x1.scale, x1.width, x1.height, x1.x, x1.y]).toEqual([3, 1600 / 3, 1000 / 3, 106, 66])
      expect(x1.windowRect).toEqual({ x: -106, y: -66, width: 1600 / 3, height: 1000 / 3 })
      expect(x1.emit).toHaveBeenCalledWith('resize')
      // A small window: scale 2, and at least 1 however small
      x1.window = stub<PageWindow>({ innerWidth: 700, innerHeight: 450 })
      x1.recomputeFullScreen()
      expect([x1.scale, x1.x, x1.y]).toEqual([2, 15, 12])
      x1.window = stub<PageWindow>({ innerWidth: 200, innerHeight: 100 })
      x1.recomputeFullScreen()
      expect(x1.scale).toEqual(1)
    })
  })

  describe('loadAssets', () => {
    it('should console.debug and create assets', async () => {
      var x1 = new GameEngine()

      x1.addAsset('test', path.join(__dirname, 'fixtures/sprite.png'))

      vi.spyOn(console, 'debug').mockImplementation(() => {})
      var loading = x1.loadAssets()

      expect(x1.assets.test).toEqual(expect.any(Asset))

      ;(x1.assets.test.element as unknown as { onload: (e: object) => void }).onload({ returnValue: true })
      await loading

      expect(console.debug).toHaveBeenCalledWith('loading assets')
    })

    it('should reject with the first error', async () => {
      vi.spyOn(console, 'debug').mockImplementation(() => {})
      var x1 = new GameEngine()
      x1.addAsset('one', 'one.png')
      x1.addAsset('two', 'two.png')
      var loading = x1.loadAssets()
      ;(x1.assets.two.element as unknown as { onerror: () => void }).onerror()

      await expect(loading).rejects.toThrow('Asset failed to load: two.png')
    })
  })

  describe('loadAudio', () => {
    it('should console.debug and create audio', async () => {
      var x1 = new GameEngine()

      x1.addAudio('test', path.join(__dirname, 'fixtures/sprite.png'))

      vi.spyOn(console, 'debug').mockImplementation(() => {})
      var loading = x1.loadAudio()

      expect(x1.audio.test).toEqual(expect.any(Audio))
      ;(x1.audio.test.element as unknown as { oncanplaythrough: () => void }).oncanplaythrough()
      await loading

      expect(console.debug).toHaveBeenCalledWith('loading audio')
    })
  })

  describe('the loading event', () => {
    it('should count the assets and the audio together, and begin again for what loads later', async () => {
      vi.spyOn(console, 'debug').mockImplementation(() => {})
      var x1 = new GameEngine()
      var emit = vi.spyOn(x1, 'emit').mockImplementation(() => {})
      x1.addAsset('one', 'one.png')
      x1.addAsset('two', 'two.png')
      x1.addAudio('three', 'three.mp3')
      var loaded = (name: string) => (x1.assets[name].element as unknown as { onload: () => void }).onload()

      var loading = Promise.all([x1.loadAssets(), x1.loadAudio()])
      loaded('two')
      ;(x1.audio.three.element as unknown as { oncanplaythrough: () => void }).oncanplaythrough()
      loaded('one')
      await loading
      expect(emit.mock.calls).toEqual([1, 2, 3].map((n) => ['loading', { loaded: n, total: 3 }]))

      emit.mockClear()
      loading = Promise.all([x1.loadAssets(), Promise.resolve()])
      loaded('one')
      loaded('two')
      await loading
      expect(emit.mock.calls).toEqual([1, 2].map((n) => ['loading', { loaded: n, total: 2 }]))
    })
  })

  describe('_enforceScrollLimits', () => {
    it('should enforce limits of zero', () => {
      var x1 = new GameEngine({ minX: 0, minY: 0 })
      x1.x = -10
      x1.y = -20

      x1._enforceScrollLimits()

      expect(x1.x).toEqual(0)
      expect(x1.y).toEqual(0)
    })

    it('should keep x and y at or above the minimums, whatever the scale', () => {
      var x1 = new GameEngine()

      x1.x = 50
      x1.y = 50

      x1.minX = 100
      x1.minY = 100

      x1.scale = 1.5

      x1._enforceScrollLimits()

      expect(x1.x).toEqual(100)
      expect(x1.y).toEqual(100)
    })

    it('should keep x and y at or below the maximums, whatever the scale', () => {
      var x1 = new GameEngine()

      x1.x = 200
      x1.y = 200

      x1.maxX = 150
      x1.maxY = 150

      x1.scale = 1.5

      x1._enforceScrollLimits()

      expect(x1.x).toEqual(150)
      expect(x1.y).toEqual(150)
    })
  })

  describe('_move', () => {
    it('should correctly call methods', () => {
      var x1 = new GameEngine()

      vi.spyOn(x1, '_setMouseCoords').mockImplementation(() => {})
      vi.spyOn(x1, 'emit').mockImplementation(() => {})

      var e = spyObject(['preventDefault', 'stopPropagation'])

      x1._move(stub<MouseEvent>(e))

      expect(x1._setMouseCoords).toHaveBeenCalledWith(e)
      expect(x1.emit).toHaveBeenCalledWith('mousemove', e)

      expect(e.preventDefault).toHaveBeenCalledWith()
      expect(e.stopPropagation).toHaveBeenCalledWith()
    })
  })

  describe('_setMouseCoords', () => {
    it('should correctly set mouseX and mouseY respecting scale', () => {
      var x1 = new GameEngine()

      x1.x = 50
      x1.y = 50

      x1.scale = 1.5

      var e = { x: 30, y: 60 }

      x1._setMouseCoords(e)

      expect(x1.mouseX).toEqual(-30)
      expect(x1.mouseY).toEqual(-10)
    })

    it('should map client coordinates to canvas pixels when the canvas is offset and scaled by CSS', () => {
      var x1 = new GameEngine()
      x1.element = stub<HTMLCanvasElement>({ width: 640, height: 400, getBoundingClientRect: () => ({ left: 100, top: 50, width: 1280, height: 800 }) })

      x1._setMouseCoords({ clientX: 740, clientY: 450, x: 740, y: 450 })

      expect(x1.mouseX).toEqual(320)
      expect(x1.mouseY).toEqual(200)
    })
  })

  describe('pointAt', () => {
    it('should give an event its own place in game coordinates without moving the mouse', () => {
      var x1 = new GameEngine()
      x1.element = stub<HTMLCanvasElement>({ width: 640, height: 400, getBoundingClientRect: () => ({ left: 100, top: 50, width: 1280, height: 800 }) })
      x1.scale = 2
      x1.x = -10
      x1.y = 5
      x1.mouseX = 1
      x1.mouseY = 2

      expect(x1.pointAt(stub<Place>({ clientX: 740, clientY: 450 }))).toEqual({ x: 170, y: 95 })
      expect(x1.pointAt({ x: 40, y: 10 })).toEqual({ x: 30, y: 0 })
      expect([x1.mouseX, x1.mouseY]).toEqual([1, 2])
    })
  })

  describe('bootElement', () => {
    it('should boot element in DOM', () => {
      var x1 = new GameEngine()
      vi.spyOn(x1, '_bindMouseWheel').mockImplementation(() => {})

      vi.spyOn(console, 'debug').mockImplementation(() => {})
      x1.bootElement()

      expect(x1.element).toBeDefined()
      expect(x1._bindMouseWheel).toHaveBeenCalled()
    })

    it('should not throw when fullscreen', () => {
      var x1 = new GameEngine({ fullscreen: true })
      vi.spyOn(x1, 'recomputeFullScreen').mockImplementation(() => {})
      vi.spyOn(x1, '_bindMouseWheel').mockImplementation(() => {})

      var fn!: () => void
      vi.spyOn(Util, 'debounce').mockImplementation((f) => { fn = f; return undefined as never })

      vi.spyOn(console, 'debug').mockImplementation(() => {})
      x1.bootElement()

      fn()
    })
  })

  describe('_drawHUD', () => {
    it('should call context functions correctly', () => {
      var context = spyObject(['save', 'scale', 'fillText', 'restore'])

      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 7,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150
      }))

      x1.width = 5
      x1.height = 6

      var ctx = stub<CanvasRenderingContext2D>(context)
      x1._drawHUD(ctx)

      expect(context.save).toHaveBeenCalledWith()
      expect(ctx.font).toEqual('14px Arial')
      expect(ctx.fillStyle).toEqual('white')
      expect(context.fillText).toHaveBeenCalledWith('Screen (X: 3 Y: 4 W: 5 H: 6) Zoom: 700% Mouse (X: NaN Y: NaN) Limits Min: (X: 100, Y: 100) Limit Max: (X: 150, Y: 150)', 10, 20)
      expect(context.restore).toHaveBeenCalledWith()
    })
  })

  describe('_tick', () => {
    it('should call context functions correctly', () => {
      var context = spyObject(['save', 'fillRect', 'scale', 'translate', 'restore'])

      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 7,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150
      }))

      x1.element = stub<HTMLCanvasElement>({ getContext: () => {}, width: 200, height: 300 })
      x1.running = true

      vi.spyOn(x1.element, 'getContext').mockReturnValue(stub<CanvasRenderingContext2D>(context))

      addSpies(x1, ['update', 'sortScenesZ', 'drawScenes', 'drawEntities'])

      vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)

      x1._tick()

      expect(x1.sortScenesZ).toHaveBeenCalledWith()
      expect(x1.drawScenes).toHaveBeenCalledWith(context)
      expect(x1.drawEntities).toHaveBeenCalledWith(context)

      expect(context.save).toHaveBeenCalledWith()
      expect(context.scale).toHaveBeenCalledWith(7, 7)
      expect(context.translate).toHaveBeenCalledWith(3, 4)
      expect(context.fillRect).toHaveBeenCalledWith(0, 0, 200, 300)
      expect(context.restore).toHaveBeenCalledWith()

      expect(window.requestAnimationFrame).toHaveBeenCalledWith(expect.any(Function))
    })

    it('should not call sortScenesZ if order maps exist', () => {
      var context = spyObject(['save', 'fillRect', 'scale', 'translate', 'restore'])

      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 7,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150
      }))

      x1.element = stub<HTMLCanvasElement>({ getContext: () => {}, width: 200, height: 300 })

      x1._sceneOrderMap = {}

      vi.spyOn(x1.element, 'getContext').mockReturnValue(stub<CanvasRenderingContext2D>(context))

      addSpies(x1, ['update', 'sortScenesZ', 'drawScenes', 'drawEntities'])

      x1._tick()

      expect(x1.sortScenesZ).not.toHaveBeenCalledWith()
    })

    it('should call _drawHUD if showHUD is set', () => {
      var context = spyObject(['save', 'fillRect', 'scale', 'translate', 'restore'])

      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 7,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150,
        showHUD: true
      }))

      x1.element = stub<HTMLCanvasElement>({ getContext: () => {}, width: 200, height: 300 })

      x1._sceneOrderMap = {}

      vi.spyOn(x1.element, 'getContext').mockReturnValue(stub<CanvasRenderingContext2D>(context))

      addSpies(x1, ['update', 'sortScenesZ', 'drawScenes', 'drawEntities', '_drawHUD'])

      x1._tick()

      expect(x1._drawHUD).toHaveBeenCalledWith(context)
    })
  })

  describe('steps', () => {
    var x1: GameEngine, context: Record<'save' | 'fillRect' | 'scale' | 'translate' | 'restore', Stub>
    beforeEach(() => {
      context = spyObject(['save', 'fillRect', 'scale', 'translate', 'restore'])
      x1 = new GameEngine()
      x1.element = stub<HTMLCanvasElement>({ getContext: () => context, width: 200, height: 300 })
      addSpies(x1, ['drawScenes', 'drawEntities'])
    })

    it('should run fixed steps for the time since the last frame, carrying the remainder', () => {
      vi.spyOn(x1, 'update').mockImplementation(() => {})
      vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1040).mockReturnValueOnce(1050)
      x1._tick()
      expect(x1.update).not.toHaveBeenCalled()
      x1._tick()
      expect(vi.mocked(x1.update).mock.calls.length).toEqual(2)
      expect(vi.mocked(x1.update).mock.calls[0]).toEqual([1 / 60])
      x1._tick()
      expect(vi.mocked(x1.update).mock.calls.length).toEqual(3)
    })

    it('should catch up at most a quarter of a second', () => {
      vi.spyOn(x1, 'update').mockImplementation(() => {})
      vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(9000)
      x1._tick()
      x1._tick()
      expect(vi.mocked(x1.update).mock.calls.length).toEqual(15)
    })

    it('should follow the step rate', () => {
      x1.stepRate = 30
      vi.spyOn(x1, 'update').mockImplementation(() => {})
      x1.step()
      expect(x1.update).toHaveBeenCalledWith(1 / 30)
    })

    it('should sample input, update, run timers, then animate, in each step', () => {
      var order: string[] = []
      vi.spyOn(x1.input, 'beginStep').mockImplementation(() => order.push('input'))
      vi.spyOn(x1, 'update').mockImplementation(() => order.push('update'))
      x1.after(0, () => order.push('timer'))
      vi.spyOn(x1, 'animateScenes').mockImplementation((ms) => order.push('scenes ' + Math.round(ms)))
      vi.spyOn(x1, 'animateEntities').mockImplementation((ms) => order.push('entities ' + Math.round(ms)))
      x1.step()
      expect(order).toEqual(['input', 'update', 'timer', 'scenes 17', 'entities 17'])
    })

    it('should count game time', () => {
      x1.step()
      x1.step()
      expect(x1.time).toBeCloseTo(2 / 60, 9)
    })
  })

  describe('timers', () => {
    var x1: GameEngine
    beforeEach(() => { x1 = new GameEngine() })

    it('should call a function after some game time', () => {
      var fn = vi.fn()
      x1.after(0.05, fn)
      x1.step(); x1.step()
      expect(fn).not.toHaveBeenCalled()
      x1.step()
      expect(fn).toHaveBeenCalled()
    })

    it('should call a function repeatedly', () => {
      var fn = vi.fn()
      x1.every(0.1, fn)
      for (var i = 0; i < 30; i++) x1.step()
      expect(fn.mock.calls.length).toEqual(5)
    })

    it('should cancel a timer, and all timers', () => {
      var a = vi.fn()
      var b = vi.fn()
      x1.after(0.01, a).cancel()
      x1.every(0.01, b)
      x1.clearTimers()
      for (var i = 0; i < 5; i++) x1.step()
      expect(a).not.toHaveBeenCalled()
      expect(b).not.toHaveBeenCalled()
    })
  })

  describe('modes', () => {
    it('should exit the old mode and enter the new one, passing the old one', () => {
      var x1 = new GameEngine()
      var a = { exit: vi.fn() }
      var b = { enter: vi.fn() }
      x1.setMode(a)
      x1.setMode(b)
      expect(a.exit).toHaveBeenCalled()
      expect(b.enter).toHaveBeenCalledWith(a)
      expect(x1.mode).toBe(b)
    })

    it('should update the mode each step by default', () => {
      var x1 = new GameEngine()
      var mode = { update: vi.fn() }
      x1.setMode(mode)
      x1.step()
      expect(mode.update).toHaveBeenCalledWith(1 / 60)
    })

    it('should draw the mode over the scenes', () => {
      var context = spyObject(['save', 'fillRect', 'scale', 'translate', 'restore'])
      var x1 = new GameEngine()
      x1.element = stub<HTMLCanvasElement>({ width: 10, height: 10 })
      var order: string[] = []
      vi.spyOn(x1, 'drawScenes').mockImplementation(() => order.push('scenes'))
      vi.spyOn(x1, 'drawEntities').mockImplementation(() => order.push('entities'))
      x1.setMode({ draw: () => order.push('mode') })
      x1.draw(stub<CanvasRenderingContext2D>(context))
      expect(order).toEqual(['scenes', 'entities', 'mode'])
    })
  })

  describe('_panZoom', () => {
    it('should correctly call methods', () => {
      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 7,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150,
        showHUD: true,
        enableScroll: false
      }))

      addSpies(x1, ['_enforceScrollLimits', '_setMouseCoords'])

      var e: FakeWheel = spyObject(['preventDefault', 'stopPropagation'])

      e.deltaX = 10
      e.deltaY = -5

      x1._panZoom(stub<WheelEvent>(e))

      expect(x1._enforceScrollLimits).toHaveBeenCalledWith()
      expect(x1._setMouseCoords).toHaveBeenCalledWith(e)

      expect(e.preventDefault).toHaveBeenCalledWith()
      expect(e.stopPropagation).toHaveBeenCalledWith()

      expect(x1.x).toEqual(3)
      expect(x1.y).toEqual(4)
    })

    it('should respond to shiftKey and enableZoom', () => {
      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 1,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150,
        enableZoom: true
      }))

      x1.element = stub<HTMLCanvasElement>({ width: 400, height: 500 })
      x1.width = 400
      x1.height = 500

      addSpies(x1, ['_enforceScrollLimits', '_setMouseCoords'])

      var e: FakeWheel = spyObject(['preventDefault', 'stopPropagation'])

      e.shiftKey = true
      e.deltaX = 10
      e.deltaY = -5

      x1._panZoom(stub<WheelEvent>(e))

      expect(x1._enforceScrollLimits).toHaveBeenCalledWith()
      expect(x1._setMouseCoords).toHaveBeenCalledWith(e)

      expect(e.preventDefault).toHaveBeenCalledWith()
      expect(e.stopPropagation).toHaveBeenCalledWith()

      expect(x1.x).toEqual(13.5263157894737)
      expect(x1.y).toEqual(17.157894736842138)
      expect(x1.scale).toEqual(0.95)
    })

    it('should respond to shiftKey and enableZoom and respect minScale', () => {
      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 1,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150,
        enableZoom: true,
        minScale: 0.98
      }))

      x1.element = stub<HTMLCanvasElement>({ width: 400, height: 500 })
      x1.width = 400
      x1.height = 500

      addSpies(x1, ['_enforceScrollLimits', '_setMouseCoords'])

      var e: FakeWheel = spyObject(['preventDefault', 'stopPropagation'])

      e.shiftKey = true
      e.deltaX = 10
      e.deltaY = -5

      x1._panZoom(stub<WheelEvent>(e))

      expect(x1._enforceScrollLimits).toHaveBeenCalledWith()
      expect(x1._setMouseCoords).toHaveBeenCalledWith(e)

      expect(e.preventDefault).toHaveBeenCalledWith()
      expect(e.stopPropagation).toHaveBeenCalledWith()

      expect(x1.x).toEqual(7.081632653061234)
      expect(x1.y).toEqual(9.102040816326536)
      expect(x1.scale).toEqual(0.98)
    })

    it('should respond to shiftKey and enableZoom and respect maxScale', () => {
      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 1,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150,
        enableZoom: true,
        maxScale: 1.05
      }))

      x1.element = stub<HTMLCanvasElement>({ width: 400, height: 500 })
      x1.width = 400
      x1.height = 500

      addSpies(x1, ['_enforceScrollLimits', '_setMouseCoords'])

      var e: FakeWheel = spyObject(['preventDefault', 'stopPropagation'])

      e.shiftKey = true
      e.deltaX = 10
      e.deltaY = 20

      x1._panZoom(stub<WheelEvent>(e))

      expect(x1._enforceScrollLimits).toHaveBeenCalledWith()
      expect(x1._setMouseCoords).toHaveBeenCalledWith(e)

      expect(e.preventDefault).toHaveBeenCalledWith()
      expect(e.stopPropagation).toHaveBeenCalledWith()

      expect(x1.x).toEqual(-6.523809523809518)
      expect(x1.y).toEqual(-7.904761904761926)
      expect(x1.scale).toEqual(1.05)
    })

    it('should not follow a turn that would take the scale to nothing, without a minScale', () => {
      var x1 = new GameEngine({ enableZoom: true, x: 3, y: 4 })
      x1.element = stub<HTMLCanvasElement>({ width: 400, height: 500 })
      x1.width = 400
      x1.height = 500
      var e: FakeWheel = spyObject(['preventDefault', 'stopPropagation'])
      e.shiftKey = true
      e.deltaY = -100

      x1._panZoom(stub<WheelEvent>(e))

      expect([x1.scale, x1.x, x1.y]).toEqual([1, 3, 4])
    })

    it('should respond enableScroll', () => {
      var x1 = new GameEngine(stub<GameEngineOptions>({
        x: 3,
        y: 4,
        scale: 1,
        rotate: 8,
        minX: 100,
        minY: 100,
        maxX: 150,
        maxY: 150,
        enableScroll: true
      }))

      x1.element = stub<HTMLCanvasElement>({ width: 400, height: 500 })
      x1.width = 400
      x1.height = 500

      addSpies(x1, ['_enforceScrollLimits', '_setMouseCoords'])

      var e: FakeWheel = spyObject(['preventDefault', 'stopPropagation'])

      e.deltaX = 10
      e.deltaY = -5

      x1._panZoom(stub<WheelEvent>(e))

      expect(x1._enforceScrollLimits).toHaveBeenCalledWith()
      expect(x1._setMouseCoords).toHaveBeenCalledWith(e)

      expect(e.preventDefault).toHaveBeenCalledWith()
      expect(e.stopPropagation).toHaveBeenCalledWith()

      expect(x1.x).toEqual(13)
      expect(x1.y).toEqual(-1)
    })
  })

  it('should run on an element given it, without the page, its mouse bound', () => {
    const listeners: Record<string, Listener> = {}
    const element = { width: 640, height: 400, getContext: () => null, addEventListener: (name: string, fn: Listener) => { listeners[name] = fn } }
    const game = new GameEngine({ enableScroll: false, enableZoom: false, scale: 2 })
    expect(game.attach(stub<HTMLCanvasElement>(element))).toBe(game)
    expect(game.element).toBe(element)
    expect([game.width, game.height]).toEqual([320, 200])
    const clicks: number[][] = []
    game.showScreen(new Screen({ click: (x, y) => { clicks.push([x, y, game.mouseButton]); return true } }))
    listeners.pointerdown({ x: 40, y: 20, button: 2 })
    expect(clicks).toEqual([[20, 10, 2]])
  })

  describe('start', () => {
    // Let the promises already settled run what waits on them (the specs take setTimeout away)
    var settle = async () => { for (var i = 0; i < 20; i++) await null }

    it('should load, boot, init and then run', async () => {
      var x1 = new GameEngine()
      addSpies(x1, ['loadAssets', 'loadAudio', 'bootElement', 'init', '_tick'])
      var order: string[] = []
      vi.mocked(x1.loadAssets).mockImplementation(async () => { await null; order.push('assets') })
      vi.mocked(x1.loadAudio).mockImplementation(async () => { order.push('audio') })
      vi.mocked(x1.bootElement).mockImplementation(() => { order.push('boot') })
      vi.mocked(x1.init).mockImplementation(async () => { await null; order.push('init') })
      vi.spyOn(console, 'debug').mockImplementation(() => {})
      var fn!: () => void
      vi.spyOn(global, 'setTimeout').mockImplementation((f) => { fn = fn || f; return noTimer })

      var starting = x1.start()
      expect(x1.running).toBeFalsy()
      await starting

      expect(order).toEqual(['audio', 'assets', 'boot', 'init'])
      expect(x1.running).toBe(true)
      expect(console.debug).toHaveBeenCalledWith('starting')
      expect(console.debug).toHaveBeenCalledWith('started')
      expect(global.setTimeout).toHaveBeenCalledWith(expect.any(Function), 0)

      fn()
      expect(x1._tick).toHaveBeenCalledWith()
    })

    it('should reject, and not run, when init fails', async () => {
      for (var init of [() => { throw new Error('ERROR') }, async () => { throw new Error('ERROR') }]) {
        var x1 = new GameEngine()
        addSpies(x1, ['loadAssets', 'loadAudio', 'bootElement', '_tick'])
        x1.init = init
        vi.spyOn(console, 'debug').mockImplementation(() => {})
        vi.spyOn(global, 'setTimeout').mockImplementation(() => noTimer)

        await expect(x1.start()).rejects.toThrow('ERROR')

        expect(x1.running).toBeFalsy()
        expect(console.debug).not.toHaveBeenCalledWith('started')
        expect(global.setTimeout).not.toHaveBeenCalled()
      }
    })

    it('should reject before booting when a file fails to load', async () => {
      var x1 = new GameEngine()
      addSpies(x1, ['loadAssets', 'loadAudio', 'bootElement', 'init', '_tick'])
      vi.mocked(x1.loadAudio).mockRejectedValue(new Error('Audio failed to load: a.mp3'))
      vi.spyOn(console, 'debug').mockImplementation(() => {})

      await expect(x1.start()).rejects.toThrow('Audio failed to load: a.mp3')
      expect(x1.bootElement).not.toHaveBeenCalled()
    })

    it('should give up when the signal aborts: while loading, and during init', async () => {
      vi.spyOn(console, 'debug').mockImplementation(() => {})
      var control = new AbortController()
      var x1 = new GameEngine()
      addSpies(x1, ['bootElement', 'init', '_tick'])
      x1.addAsset('one', 'one.png')
      var starting = x1.start({ signal: control.signal })
      control.abort(new Error('left the page'))
      await expect(starting).rejects.toThrow('left the page')
      expect(x1.bootElement).not.toHaveBeenCalled()

      var control2 = new AbortController()
      var x2 = new GameEngine()
      addSpies(x2, ['bootElement', 'init', '_tick'])
      vi.mocked(x2.init).mockImplementation(async () => { control2.abort(new Error('left again')) })
      await expect(x2.start({ signal: control2.signal })).rejects.toThrow('left again')
      expect(x2.running).toBeFalsy()
    })

    it('should take the start screen away when the signal aborts', async () => {
      var control = new AbortController()
      var x1 = new GameEngine({ startScreen: { title: 'Test' } })
      addSpies(x1, ['bootElement', 'init', '_tick'])
      var context = spyObject(['save', 'fillRect', 'fillText', 'restore'])
      var removed: string[] = []
      var target = () => ({ addEventListener: () => {}, removeEventListener: (type: string) => { removed.push(type) } })
      vi.mocked(x1.bootElement).mockImplementation(() => {
        x1.element = stub<HTMLCanvasElement>(Object.assign(target(), { width: 320, height: 200, getContext: () => context }))
        x1.window = stub<PageWindow>(target())
      })
      vi.spyOn(console, 'debug').mockImplementation(() => {})

      var starting = x1.start({ signal: control.signal })
      await settle()
      expect(context.fillText).toHaveBeenCalled()
      control.abort(new Error('left the page'))

      await expect(starting).rejects.toThrow('left the page')
      expect(removed).toContain('keydown')
      expect(x1.init).not.toHaveBeenCalled()
      expect(x1.audioUnlocked).toBeFalsy()
    })

    it('should wait on the start screen for the player before init, and unlock audio', async () => {
      var x1 = new GameEngine({ startScreen: { title: 'Test' } })
      addSpies(x1, ['loadAssets', 'loadAudio', 'bootElement', 'init', '_tick'])
      var listeners: Record<string, Listener> = {}
      var target = () => ({ addEventListener: (type: string, fn: Listener) => { listeners[type] = fn }, removeEventListener: (type: string) => { delete listeners[type] } })
      var context = spyObject(['save', 'fillRect', 'fillText', 'restore'])
      var audio = { state: 'suspended', resume: vi.fn() }
      vi.mocked(x1.bootElement).mockImplementation(() => {
        x1.element = stub<HTMLCanvasElement>(Object.assign(target(), { width: 320, height: 200, getContext: () => context }))
        x1.window = stub<PageWindow>(Object.assign(target(), { AudioContext: function () { return audio } }))
      })
      vi.spyOn(console, 'debug').mockImplementation(() => {})
      // Events are delivered on a timeout; collect them to run by hand
      var queued: Array<(_: void) => void> = []
      vi.spyOn(global, 'setTimeout').mockImplementation((f) => queued.push(f) as unknown as ReturnType<typeof setTimeout>)
      var unlocked = vi.fn()
      x1.addEventListener('audiounlocked', unlocked)

      var starting = x1.start()
      await settle()
      expect(context.fillText).toHaveBeenCalledWith('Test', 160, expect.any(Number))
      expect(context.fillText).toHaveBeenCalledWith('Click or press any key to start', 160, expect.any(Number))
      expect(x1.init).not.toHaveBeenCalled()

      // Tab alone does not start the game; another key does
      listeners.keydown({ type: 'keydown', key: 'Tab' })
      await settle()
      expect(x1.init).not.toHaveBeenCalled()
      listeners.keydown({ type: 'keydown', key: 'Enter' })
      // Inside the key's own handler: browsers allow it only there
      expect(x1.audioContext).toBe(audio)
      expect(audio.resume).toHaveBeenCalled()
      expect(x1.audioUnlocked).toBe(true)
      await starting
      expect(x1.init).toHaveBeenCalled()
      queued.filter((f) => f.length === 0 && f !== x1._tick).forEach((f) => { try { f() } catch  {} })
      expect(unlocked.mock.calls.map(([e]) => [e.type, e.target])).toEqual([['audiounlocked', x1]])
      expect(listeners.keydown).toBeUndefined()
      expect(listeners.pointerdown).toBeUndefined()
    })

    it('should draw a subtitle and a logo in the corner on the start screen', async () => {
      var x1 = new GameEngine({ startScreen: { title: 'Test', subtitle: '1991 Somebody', logo: stub<HTMLImageElement>({ complete: true, naturalWidth: 300, naturalHeight: 200 }), logoHeight: 20 } })
      addSpies(x1, ['loadAssets', 'loadAudio', 'bootElement', 'init', '_tick'])
      var context = spyObject(['save', 'fillRect', 'fillText', 'restore', 'drawImage'])
      vi.mocked(x1.bootElement).mockImplementation(() => {
        x1.element = stub<HTMLCanvasElement>({ width: 320, height: 200, getContext: () => context, addEventListener: () => {} })
        x1.window = stub<PageWindow>({ addEventListener: () => {} })
      })
      vi.spyOn(console, 'debug').mockImplementation(() => {})
      x1.start()
      await settle()
      expect(context.fillText).toHaveBeenCalledWith('1991 Somebody', 160, expect.any(Number))
      // 30 wide (300 x 200 at 20 high), at the bottom right with a 5-pixel margin
      expect(context.drawImage).toHaveBeenCalledWith(x1.startScreen?.logo, 285, 175, 30, 20)
    })

    it('should not show a start screen unless asked', async () => {
      var x1 = new GameEngine()
      expect(x1.startScreen).toBe(null)
      addSpies(x1, ['loadAssets', 'loadAudio', 'bootElement', 'init', '_tick', 'showStartScreen'])
      vi.spyOn(console, 'debug').mockImplementation(() => {})
      vi.spyOn(global, 'setTimeout').mockImplementation(() => noTimer)
      await x1.start()
      expect(x1.showStartScreen).not.toHaveBeenCalled()
      expect(x1.init).toHaveBeenCalled()
    })

    it('should resume an existing audio context when unlocking', () => {
      var audio = { state: 'suspended', resume: vi.fn() }
      var x1 = new GameEngine({ audioContext: stub<AudioContext>(audio) })
      expect(x1.unlockAudio()).toBe(audio)
      expect(audio.resume).toHaveBeenCalled()
    })

  })

  it('should go on after an error in a frame, reporting each different one once', () => {
    const frames: FrameRequestCallback[] = []
    const saved = global.window
    global.window = stub<PageWindow>({ requestAnimationFrame: (fn: FrameRequestCallback) => frames.push(fn), addEventListener () {}, removeEventListener () {} })
    try {
      const errors: string[] = []
      const game = new GameEngine({ enableScroll: false, enableZoom: false, onError: (e) => errors.push((e as Error).message) })
      const context = spyObject('context', ['save', 'restore', 'scale', 'translate', 'fillRect', 'setTransform'])
      game.element = stub<HTMLCanvasElement>({ width: 10, height: 10, getContext: () => context })
      game.running = true
      game.update = () => { throw new Error('broken part') }
      game._accumulator = 1
      game._tick()
      game._accumulator = 1
      game._tick()
      expect(frames.length).toBe(2)
      expect(errors).toEqual(['broken part'])
      expect(context.setTransform).toHaveBeenCalled()
    } finally {
      global.window = saved
    }
  })
})

describe('GameEngine at the screen\'s density', () => {
  // A page on a screen of a density, which the specs can change as moving the window to another screen does
  const booted = (options: GameEngineOptions, density: number) => {
    const queries: Array<{ media: string, change: () => void }> = []
    const win = {
      innerWidth: 701,
      innerHeight: 450,
      devicePixelRatio: density,
      addEventListener () {},
      matchMedia: (media: string) => ({ addEventListener: (type: string, change: () => void) => { queries.push({ media, change }) } })
    }
    const doc = { hidden: false, defaultView: win, addEventListener () {} }
    const size: Record<string, string> = { width: '300', height: '150' }
    vi.spyOn(document, 'getElementById').mockReturnValue(stub<HTMLElement>({ ownerDocument: doc, getAttribute: (name: string) => size[name] }))
    const canvas = { width: 0, height: 0, style: {} as Record<string, string>, classList: { add () {} }, addEventListener () {}, getBoundingClientRect: () => ({ left: 10, top: 20, width: 300, height: 150 }) }
    vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLCanvasElement>(canvas))
    const game = new GameEngine(options)
    vi.spyOn(game, 'emit').mockImplementation(() => {})
    game.bootElement()
    return { game, canvas, queries, move: (to: number) => { win.devicePixelRatio = to; queries[queries.length - 1].change() } }
  }

  it('should leave the canvas at the page\'s density unless asked', () => {
    const { game, canvas, queries } = booted({}, 2)
    expect([canvas.width, canvas.height, game.pixelRatio]).toEqual([300, 150, 1])
    expect(canvas.style).toEqual({ touchAction: 'none' })
    expect(queries).toEqual([])
  })

  it('should give the canvas the screen\'s pixels, at its size on the page, and keep the game\'s coordinates', () => {
    const { game, canvas } = booted({ hiDPI: true, scale: 2 }, 2)
    expect([canvas.width, canvas.height, game.pixelRatio]).toEqual([600, 300, 2])
    expect(canvas.style).toMatchObject({ width: '300px', height: '150px' })
    expect([game.width, game.height]).toEqual([150, 75])
    expect(game.pointAt({ x: 0, y: 0, clientX: 160, clientY: 95 })).toEqual({ x: 75, y: 37.5 })

    const context = spyObject('context', ['save', 'restore', 'scale', 'translate', 'fillRect'])
    game.draw(stub<CanvasRenderingContext2D>(context))
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 600, 300)
    expect(context.scale).toHaveBeenCalledWith(4, 4)
  })

  it('should follow the density each time it changes, and say resize', () => {
    const { game, canvas, queries, move } = booted({ hiDPI: true }, 1)
    expect(queries[0].media).toEqual('(resolution: 1dppx)')
    move(1.5)
    expect([canvas.width, canvas.height, game.width, game.height]).toEqual([450, 225, 300, 150])
    expect(game.emit).toHaveBeenCalledWith('resize')
    move(3)
    expect([canvas.width, game.width]).toEqual([900, 300])
    expect(queries.map((q) => q.media)).toEqual(['(resolution: 1dppx)', '(resolution: 1.5dppx)', '(resolution: 3dppx)'])
  })

  it('should fill the window, and fit a block to whole pixels of the screen', () => {
    const { game, canvas, move } = booted({ hiDPI: true, fullscreen: true, block: { width: 200, height: 150 }, maxScale: 4 }, 2)
    expect([canvas.width, canvas.height]).toEqual([1402, 900])
    expect(canvas.style).toMatchObject({ width: '701px', height: '450px' })
    // 6 of the screen's pixels would be 3 of the page's; 7 do not fit in the height
    expect(game.scale).toEqual(3)
    move(1)
    expect([canvas.width, game.scale]).toEqual([701, 3])

    const small = booted({ hiDPI: true, fullscreen: true, block: { width: 260, height: 180 } }, 2)
    expect(small.game.scale).toEqual(2.5)
    const capped = booted({ hiDPI: true, fullscreen: true, block: { width: 260, height: 180 }, maxScale: 2 }, 2)
    expect(capped.game.scale).toEqual(2)
  })
})

describe('GameEngine and the pointer', () => {
  const booted = (capture: (id: number) => void = () => {}) => {
    const game = new GameEngine({ enableScroll: false, enableZoom: false })
    const listeners: Record<string, Listener> = {}
    const setPointerCapture = vi.fn(capture)
    game.element = stub<HTMLCanvasElement>({ setPointerCapture, addEventListener: (name: string, fn: Listener) => { listeners[name] = fn } })
    game._bindMouseWheel()
    const sent: string[] = []
    vi.spyOn(game, 'emit').mockImplementation((name) => { sent.push(name + ' ' + game.mouseX + ',' + game.mouseY + ' ' + game.mouseButton) })
    const fire = (type: string, x: number, y: number, e: object = {}) => listeners['pointer' + type]({ type: 'pointer' + type, x, y, pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 0, preventDefault () {}, stopPropagation () {}, ...e })
    return { game, sent, fire, setPointerCapture }
  }
  const touch = { pointerType: 'touch' }

  it('should follow a press until its release, and go on where it cannot', () => {
    const { sent, fire, setPointerCapture } = booted()
    fire('down', 1, 2, { buttons: 1 })
    fire('up', -5, 2)
    expect(setPointerCapture).toHaveBeenCalledWith(7)
    expect(sent).toEqual(['mousedown 1,2 0', 'mouseup -5,2 0'])

    const locked = booted(() => { throw new Error('InvalidStateError') })
    locked.fire('down', 1, 2)
    expect(locked.sent).toEqual(['mousedown 1,2 0'])
  })

  it('should tell the presses and releases of a second button from moves', () => {
    const { sent, fire } = booted()
    fire('down', 1, 1, { button: 0, buttons: 1 })
    fire('move', 2, 1, { button: -1, buttons: 1 })
    fire('move', 2, 1, { button: 2, buttons: 3 })
    fire('move', 2, 1, { button: 1, buttons: 7 })
    fire('move', 3, 1, { button: 2, buttons: 5 })
    fire('move', 3, 1, { button: 0, buttons: 4 })
    fire('up', 4, 1, { button: 1 })
    expect(sent).toEqual(['mousedown 1,1 0', 'mousemove 2,1 0', 'mousedown 2,1 2', 'mousedown 2,1 1', 'mouseup 3,1 1', 'mouseup 3,1 1', 'mouseup 4,1 1'])
  })

  it('should take the first finger as the mouse, moved to where it comes down, and no other', () => {
    const { game, sent, fire } = booted()
    const screen = game.showScreen(new Screen())
    fire('down', 30, 40, touch)
    expect(screen.pointer).toEqual({ x: 30, y: 40 })
    fire('down', 90, 90, { ...touch, isPrimary: false })
    fire('move', 91, 90, { ...touch, isPrimary: false, button: -1 })
    fire('up', 91, 90, { ...touch, isPrimary: false })
    fire('up', 31, 40, touch)
    expect(sent).toEqual(['mousemove 30,40 undefined', 'mousedown 30,40 0', 'mouseup 31,40 0'])
  })

  it('should let go of a press the browser takes, without acting on it', () => {
    const { game, sent, fire } = booted()
    const screen = game.showScreen(new Screen())
    vi.spyOn(screen, 'letGo')
    vi.spyOn(screen, 'mouseUp')
    fire('down', 30, 40, touch)
    fire('cancel', 0, 0, touch)
    expect(screen.letGo).toHaveBeenCalled()
    expect(screen.mouseUp).not.toHaveBeenCalled()
    expect(sent.at(-1)).toEqual('mouseup 30,40 0')
  })

  it('should let sound asked for as a finger comes down play as it lifts, once', () => {
    const { game, fire } = booted()
    const context = { state: 'suspended', resume: vi.fn() }
    game.audioContext = stub<AudioContext>(context)
    fire('down', 1, 1, touch)
    game.unlockAudio()
    expect(context.resume).toHaveBeenCalledTimes(1)
    fire('up', 1, 1, touch)
    expect(context.resume).toHaveBeenCalledTimes(2)
    fire('up', 1, 1, touch)
    expect(context.resume).toHaveBeenCalledTimes(2)
  })
})

describe('GameEngine pause and resume', () => {
  const saved = global.window
  let clock = 0
  let events: string[]

  // A game whose frames the specs run by hand, each a tenth of a second (six steps) after the last
  const running = (options: GameEngineOptions = {}) => {
    const game = new GameEngine({ enableScroll: false, enableZoom: false, ...options })
    const context = spyObject('context', ['save', 'restore', 'scale', 'translate', 'fillRect', 'setTransform'])
    game.element = stub<HTMLCanvasElement>({ width: 10, height: 10, getContext: () => context })
    game.running = true
    vi.spyOn(game, 'update')
    vi.spyOn(game, 'draw')
    events = []
    vi.spyOn(game, 'emit').mockImplementation((type) => { events.push(type) })
    return game
  }
  const frame = (game: GameEngine) => { clock += 100; game._tick() }

  beforeEach(() => {
    clock = 1000
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
    global.window = stub<PageWindow>({ requestAnimationFrame: () => 0, addEventListener () {} })
  })
  afterEach(() => { global.window = saved })

  it('should run no steps while paused, go on drawing, and not catch up afterwards', () => {
    const game = running()
    const due = vi.fn()
    game.after(0.15, due)
    frame(game)
    frame(game)
    expect(game.update).toHaveBeenCalledTimes(6)

    game.pause()
    expect(game.paused).toBe(true)
    for (let i = 0; i < 20; i++) frame(game)
    expect(game.update).toHaveBeenCalledTimes(6)
    expect(game.draw).toHaveBeenCalledTimes(22)
    expect(due).not.toHaveBeenCalled()

    game.resume()
    expect(game.paused).toBe(false)
    frame(game)
    expect(game.update).toHaveBeenCalledTimes(12)
    expect(due).toHaveBeenCalledTimes(1)
    expect(events).toEqual(['paused', 'resumed'])
  })

  it('should run no more steps of a frame once one of them has paused the game', () => {
    const game = running()
    game.update = vi.fn(() => game.pause())
    frame(game)
    frame(game)
    frame(game)
    expect(game.update).toHaveBeenCalledTimes(1)
  })

  it('should say so once, however often it is asked', () => {
    const game = running()
    game.resume()
    game.pause()
    game.pause()
    game.resume()
    game.resume()
    expect(events).toEqual(['paused', 'resumed'])
  })

  it('should forget the keys pressed while paused, but not that one was let go', () => {
    const game = running({ keys: { fire: ['Space'], jump: ['KeyX'] } })
    game.input.keyDown({ code: 'Space' })
    game.step()
    game.pause()
    game.input.keyUp({ code: 'Space' })
    game.input.keyDown({ code: 'KeyX' })
    game.resume()
    game.step()
    expect(game.input.pressed('jump')).toBe(false)
    expect(game.input.down('jump')).toBe(true)
    expect(game.input.released('fire')).toBe(true)
  })

  // The page the game is in, hidden and shown by the specs
  const page = (game: GameEngine, hidden = false) => {
    let changed: (() => void) | null = null
    const doc = { hidden, defaultView: global.window, addEventListener: (type: string, fn: () => void) => { if (type === 'visibilitychange') changed = fn } }
    vi.spyOn(document, 'getElementById').mockReturnValue(stub<HTMLElement>({ ownerDocument: doc, getAttribute: () => '10' }))
    vi.spyOn(game, '_bindMouseWheel').mockImplementation(() => {})
    game.bootElement()
    return { show: (shown: boolean) => { doc.hidden = !shown; changed?.() } }
  }

  it('should pause while the page is hidden, and hold the shared sound', () => {
    const audio = { state: 'running', suspend: vi.fn(() => { audio.state = 'suspended' }), resume: vi.fn(() => { audio.state = 'running' }) }
    const game = running({ audioContext: stub<AudioContext>(audio) })
    const { show } = page(game)
    expect(game.paused).toBe(false)

    show(false)
    expect(game.paused).toBe(true)
    expect(audio.state).toBe('suspended')
    show(true)
    expect(game.paused).toBe(false)
    expect(audio.state).toBe('running')
    expect(events).toEqual(['paused', 'resumed'])
  })

  it('should leave the sound suspended if it was before the page was hidden', () => {
    const audio = { state: 'suspended', suspend: vi.fn(), resume: vi.fn() }
    const { show } = page(running({ audioContext: stub<AudioContext>(audio) }))
    show(false)
    show(true)
    expect(audio.suspend).not.toHaveBeenCalled()
    expect(audio.resume).not.toHaveBeenCalled()
  })

  it('should hold the game\'s audio while the page is hidden, with no sound context or with one', () => {
    const game = running()
    const theme = { hold: vi.fn(), release: vi.fn() }
    game.audio = { theme: stub<(typeof game.audio)[string]>(theme) }
    const { show } = page(game)
    show(false)
    expect(theme.hold).toHaveBeenCalledTimes(1)
    theme.release.mockClear()
    show(true)
    expect(theme.release).toHaveBeenCalledTimes(1)
  })

  it('should hold audio loaded while the page is hidden', async () => {
    const game = running()
    const { show } = page(game)
    show(false)
    vi.spyOn(game, '_load').mockResolvedValue()
    game.addAudio('theme', 'theme.mp3')
    await game.loadAudio()
    const play = vi.fn()
    game.getAudio('theme').element = stub<HTMLAudioElement>({ play })
    game.getAudio('theme').play()
    expect(play).not.toHaveBeenCalled()
    show(true)
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('should keep the pause the game asked for when the page comes back', () => {
    const game = running()
    const { show } = page(game)
    game.pause()
    show(false)
    show(true)
    expect(game.paused).toBe(true)
    expect(events).toEqual(['paused'])

    // Resumed while hidden: it goes on when the page comes back
    show(false)
    game.resume()
    expect(game.paused).toBe(true)
    show(true)
    expect(game.paused).toBe(false)
  })

  it('should begin paused in a page opened hidden, and not mind the page if asked not to', () => {
    const behind = running()
    page(behind, true)
    expect(behind.paused).toBe(true)

    const game = running({ pauseWhenHidden: false })
    const { show } = page(game)
    show(false)
    expect(game.paused).toBe(false)
  })
})

describe('GameEngine keys to the top screen', () => {
  it('should give a key to the top screen and stop it when taken', () => {
    const game = new GameEngine({ enableScroll: false, enableZoom: false })
    const taken: string[] = []
    const screen = new Screen({})
    screen.key = (e) => { taken.push(e.code); return e.code === 'KeyA' }
    game.showScreen(screen)
    const a = { code: 'KeyA', preventDefault: vi.fn(), stopPropagation: vi.fn() }
    const b = { code: 'KeyB', preventDefault: vi.fn(), stopPropagation: vi.fn() }
    expect(game.keyToScreen(stub<KeyboardEvent>(a))).toBe(true)
    expect(game.keyToScreen(stub<KeyboardEvent>(b))).toBe(false)
    expect(taken).toEqual(['KeyA', 'KeyB'])
    expect(a.preventDefault).toHaveBeenCalled()
    expect(b.preventDefault).not.toHaveBeenCalled()
    game.hideScreen(screen)
    expect(game.keyToScreen(stub<KeyboardEvent>(a))).toBe(false)
  })
})
