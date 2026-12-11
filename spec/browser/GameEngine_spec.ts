import { describe, it, expect, afterEach, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import GameEngine from '../../lib/GameEngine.ts'
import Entity from '../../lib/Entity.ts'
import Scene from '../../lib/Scene.ts'
import SoundManager from '../../lib/SoundManager.ts'
import { blank, blocks, frames, pixel, place, tone, RED, BLUE, BLACK } from './page.ts'

type Options = ConstructorParameters<typeof GameEngine>[0]

describe('GameEngine in a browser', () => {
  let game: GameEngine

  const start = async (options: Partial<Options> = {}, width = 320, height = 200) => {
    game = new GameEngine({ targetId: place(width, height), ...options })
    await game.start()
    await frames()
    return game.element as HTMLCanvasElement
  }

  afterEach(() => {
    game.stop()
    document.body.replaceChildren()
  })

  it('takes the element\'s place, and draws what its scenes hold', async () => {
    const canvas = await start()
    expect(canvas).toBeInstanceOf(HTMLCanvasElement)
    expect(canvas.isConnected).toBe(true)
    expect([canvas.width, canvas.height]).toEqual([320, 200])
    game.addScene('s', new Scene()).addEntity('e', new Entity({ image: blocks([[RED]], 10), x: 100, y: 50 }))
    await frames()
    expect(pixel(canvas, 105, 55)).toEqual(RED)
    expect(pixel(canvas, 95, 55)).toEqual(BLACK)
  })

  it('loads its pictures before it starts', async () => {
    game = new GameEngine({ targetId: place(32, 32) })
    game.addAsset('blue', blocks([[BLUE]], 8).toDataURL())
    await game.start()
    game.addScene('s', new Scene()).addEntity('e', new Entity({ image: game.getAsset('blue') }))
    await frames()
    expect(pixel(game.element as HTMLCanvasElement, 4, 4)).toEqual(BLUE)
  })

  it('steps by the browser\'s frames, and not while it is paused', async () => {
    await start()
    let steps = 0
    game.update = () => { steps++ }
    await frames(10)
    expect(steps).toBeGreaterThan(0)
    game.pause()
    await frames()
    const before = steps
    await frames(10)
    expect(steps).toBe(before)
    game.resume()
    await frames(10)
    expect(steps).toBeGreaterThan(before)
  })

  it('knows where the mouse is, whatever the canvas\'s size on the page', async () => {
    const canvas = await start()
    const presses: number[][] = []
    game.addEventListener('mousedown', () => presses.push([game.mouseX, game.mouseY].map(Math.round)))
    await userEvent.click(canvas, { position: { x: 100, y: 50 } })
    canvas.style.width = '640px'
    canvas.style.height = '400px'
    await userEvent.click(canvas, { position: { x: 100, y: 50 } })
    expect(presses).toEqual([[100, 50], [50, 25]])
  })

  it('takes a finger as the mouse', async () => {
    await start()
    const heard: unknown[] = []
    for (const type of ['mousedown', 'mouseup'] as const) game.addEventListener(type, () => heard.push([type, Math.round(game.mouseX), Math.round(game.mouseY)]))
    // The specs' page is a frame in Vitest's own, which may be drawn smaller; a touch is given in the outer one's places
    const frame = window.frameElement!.getBoundingClientRect()
    const scale = frame.width / window.innerWidth
    const touch = (type: string, points: object[]) => cdp().send('Input.dispatchTouchEvent', { type, touchPoints: points } as never)
    await touch('touchStart', [{ x: frame.left + 120 * scale, y: frame.top + 60 * scale }])
    await touch('touchEnd', [])
    await frames()
    expect(heard).toEqual([['mousedown', 120, 60], ['mouseup', 120, 60]])
  })

  it('draws in the screen\'s own pixels when asked, its coordinates unchanged', async () => {
    const density = window.devicePixelRatio
    const canvas = await start({ hiDPI: true })
    expect([canvas.width, canvas.height]).toEqual([320 * density, 200 * density])
    expect([canvas.clientWidth, canvas.clientHeight, game.width, game.height]).toEqual([320, 200, 320, 200])
    // A picture of twice the size, drawn at half: every one of its pixels shows on a screen of twice the density
    const { canvas: stripes, context } = blank(40, 40)
    for (let x = 0; x < 40; x++) {
      context.fillStyle = x % 2 ? '#0000ff' : '#ff0000'
      context.fillRect(x, 0, 1, 40)
    }
    game.addScene('s', new Scene()).addEntity('e', new Entity({ image: stripes, x: 100, y: 50, scale: 1 / density }))
    await frames()
    expect([0, 1, 2, 3].map((i) => pixel(canvas, 100 * density + i, 50 * density + 5))).toEqual([RED, BLUE, RED, BLUE])
    let x = 0
    game.addEventListener('mousedown', () => { x = Math.round(game.mouseX) })
    await userEvent.click(canvas, { position: { x: 100, y: 50 } })
    expect(x).toBe(100)
  })

  it('hears keys held, pressed and let go', async () => {
    await start({ keys: { fire: ['Space'] } })
    let presses = 0
    let held = false
    game.update = () => {
      if (game.input.pressed('fire')) presses++
      held = game.input.down('fire')
    }
    await userEvent.keyboard('[Space>]')
    await frames(6)
    expect([presses, held]).toEqual([1, true])
    await userEvent.keyboard('[/Space]')
    await frames(6)
    expect([presses, held]).toEqual([1, false])
  })

  it('follows the window when it fills it', async () => {
    const canvas = await start({ fullscreen: true })
    expect([canvas.width, canvas.height]).toEqual([800, 600])
    try {
      await page.viewport(500, 300)
      await vi.waitFor(() => expect([canvas.width, canvas.height, game.width, game.height]).toEqual([500, 300, 500, 300]))
    } finally {
      await page.viewport(800, 600)
    }
  })

  it('is silent while the page is hidden, streamed music and declared audio too', async () => {
    // Nothing hides a page under test, so it is made to say that it is hidden
    const turn = (hidden: boolean) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    await userEvent.click(document.body)
    game = new GameEngine({ targetId: place(320, 200) })
    game.addAudio('wind', tone(5), 'audio/wav')
    await game.start()
    const context = game.unlockAudio()!
    const music = new SoundManager({ context }).playMusic(tone(5))
    const wind = game.getAudio('wind')
    wind.play()
    const silent = () => [context.state !== 'running', music.paused, wind.element.paused]
    try {
      await vi.waitFor(() => expect(silent()).toEqual([false, false, false]))
      turn(true)
      await vi.waitFor(() => expect(silent()).toEqual([true, true, true]))
      turn(false)
      await vi.waitFor(() => expect(silent()).toEqual([false, false, false]))
    } finally {
      delete (document as { hidden?: boolean }).hidden
      music.pause()
      wind.stop()
      await context.close()
    }
  })

  it('waits at its start screen for a click, which lets it play sound', async () => {
    game = new GameEngine({ targetId: place(320, 200), startScreen: { title: 'A game' } })
    let begun = false
    game.init = () => { begun = true }
    const starting = game.start()
    await frames(5)
    expect([begun, game.audioUnlocked]).toEqual([false, false])
    await userEvent.click(document.body, { position: { x: 100, y: 100 } })
    await starting
    expect([begun, game.audioUnlocked, game.audioContext!.state]).toEqual([true, true, 'running'])
  })
})
