import { describe, it, expect, vi, beforeEach } from 'vitest'
import Hotspots from '../lib/Hotspots.ts'
import type { Hotspot } from '../lib/Hotspots.ts'
import type GameEngine from '../lib/GameEngine.ts'
import { stub } from './helpers/spies.ts'

describe('Hotspots', () => {
  var spots: Hotspots
  beforeEach(() => { spots = new Hotspots() })

  it('should find a hotspot by rectangle, right and bottom exclusive', () => {
    var a = spots.add({ rect: [10, 10, 20, 20] })
    expect(spots.at(10, 10)).toBe(a)
    expect(spots.at(19, 19)).toBe(a)
    expect(spots.at(20, 15)).toBeNull()
  })

  it('should find a hotspot by box, given or looked up each time', () => {
    var fixed = spots.add({ box: { x: 10, y: 10, width: 10, height: 5 } })
    var place = { x: 100, y: 0, width: 4, height: 4 }
    var moving = spots.add({ box: () => place })
    expect(spots.at(10, 10)).toBe(fixed)
    expect(spots.at(19, 14)).toBe(fixed)
    expect(spots.at(20, 14)).toBeNull()
    expect(spots.at(10, 15)).toBeNull()
    expect(spots.at(103, 3)).toBe(moving)
    place.x = 200
    expect(spots.at(103, 3)).toBeNull()
    expect(spots.at(203, 3)).toBe(moving)
    expect(Hotspots.inside({ x: 1, y: 1, width: 2, height: 2 }, 2, 2)).toBe(true)
    expect(Hotspots.inside({ x: 1, y: 1, width: 2, height: 2 }, 3, 2)).toBe(false)
  })

  it('should find a hotspot by circle or custom test', () => {
    var c = spots.add({ circle: [100, 100, 10] })
    var custom = spots.add({ contains: (x: number, y: number) => x > 500 })
    expect(spots.at(105, 105)).toBe(c)
    expect(spots.at(600, 0)).toBe(custom)
  })

  it('should prefer earlier hotspots and skip disabled ones', () => {
    var first = spots.add<Hotspot>({ rect: [0, 0, 50, 50], enabled: false })
    var second = spots.add({ rect: [0, 0, 50, 50] })
    expect(spots.at(5, 5)).toBe(second)
    first.enabled = () => true
    expect(spots.at(5, 5)).toBe(first)
  })

  it('should give the hotspot cursor or the default', () => {
    spots.add({ rect: [0, 0, 50, 50], cursor: 'hand' })
    spots.add({ rect: [50, 0, 100, 50], cursor: () => 'look' })
    expect(spots.cursorAt(5, 5, 'arrow')).toEqual('hand')
    expect(spots.cursorAt(60, 5, 'arrow')).toEqual('look')
    expect(spots.cursorAt(500, 500, 'arrow')).toEqual('arrow')
  })

  it('should click when released over the pressed hotspot', () => {
    var onClick = vi.fn()
    var spot = spots.add({ rect: [0, 0, 50, 50], onClick })
    spots.mouseDown(5, 5)
    spots.mouseUp(6, 6)
    expect(onClick).toHaveBeenCalledWith(spot, 6, 6)
  })

  it('should not click when released elsewhere', () => {
    var onClick = vi.fn()
    spots.add({ rect: [0, 0, 50, 50], onClick })
    spots.mouseDown(5, 5)
    spots.mouseUp(200, 200)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('should send press, drag and release to the pressed hotspot', () => {
    var onDown = vi.fn()
    var onDrag = vi.fn()
    var onUp = vi.fn()
    var spot = spots.add({ rect: [0, 0, 50, 50], onDown, onDrag, onUp })
    spots.mouseDown(5, 5)
    spots.mouseMove(80, 90)
    spots.mouseUp(100, 100)
    expect(onDown).toHaveBeenCalledWith(spot, 5, 5)
    expect(onDrag).toHaveBeenCalledWith(spot, 80, 90)
    expect(onUp).toHaveBeenCalledWith(spot, 100, 100)
  })

  it('should keep the pressed hotspot cursor while dragging', () => {
    spots.add({ rect: [0, 0, 50, 50], cursor: 'grab' })
    spots.mouseDown(5, 5)
    expect(spots.cursorAt(300, 300, 'arrow')).toEqual('grab')
  })

  it('should bind to a game engine mouse events', () => {
    var handlers: Record<string, () => void> = {}
    var engine = stub<GameEngine>({ mouseX: 5, mouseY: 5, addEventListener: (event: string, fn: () => void) => { handlers[event] = fn } })
    var onClick = vi.fn()
    spots.add({ rect: [0, 0, 50, 50], onClick })
    spots.bind(engine)
    handlers.mousedown()
    handlers.mousemove()
    handlers.mouseup()
    expect(onClick).toHaveBeenCalled()
  })

  it('should clear all hotspots', () => {
    spots.add({ rect: [0, 0, 50, 50] })
    spots.clear()
    expect(spots.at(5, 5)).toBeNull()
  })
})

describe('Hotspots held and let go', () => {
  it('should say a hotspot is held while pressed and under the point, and let it go', () => {
    const h = new Hotspots()
    const a = h.add({ box: { x: 0, y: 0, width: 10, height: 10 } })
    const b = h.add({ box: { x: 20, y: 0, width: 10, height: 10 } })
    h.mouseDown(5, 5)
    expect(h.held(a, 5, 5)).toBe(true)
    expect(h.held(a, 25, 5)).toBe(false)
    expect(h.held(b, 25, 5)).toBe(false)
    h.letGo()
    expect(h.pressed).toBe(null)
    expect(h.held(a, 5, 5)).toBe(false)
  })
})
