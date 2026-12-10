import { describe, it, expect, vi } from 'vitest'
import Pointer from '../lib/Pointer.ts'
import type { PointerOptions } from '../lib/Pointer.ts'
import { stub } from './helpers/spies.ts'

describe('Pointer', () => {
  type Listener = (e: object) => void
  function page (options: Partial<PointerOptions> = {}) {
    const listeners: Record<string, Listener> = {}
    const element = {
      style: {} as Record<string, string>,
      addEventListener: (type: string, fn: Listener, _options: object) => { listeners[type] = fn },
      removeEventListener: (type: string) => { delete listeners[type] },
      getBoundingClientRect: () => ({ left: 100, top: 50 }),
      setPointerCapture: vi.fn()
    }
    const calls: [string, object][] = []
    const told = (name: string) => (e: object) => { calls.push([name, e]) }
    const pointer = new Pointer({
      element: stub<HTMLElement>(element),
      move: told('move'),
      click: told('click'),
      doubleClick: told('doubleClick'),
      dragStart: told('dragStart'),
      drag: told('drag'),
      dragEnd: told('dragEnd'),
      zoom: told('zoom'),
      ...options
    })
    // At (x, y) of the element
    const fire = (type: string, x: number, y: number, e: object = {}) =>
      listeners[type]({ pointerId: 1, pointerType: 'mouse', button: 0, timeStamp: 0, clientX: x + 100, clientY: y + 50, preventDefault: () => {}, ...e })
    const click = (x: number, y: number, timeStamp: number, e: object = {}) => {
      fire('pointerdown', x, y, { timeStamp, ...e })
      fire('pointerup', x, y, { timeStamp, ...e })
    }
    return { pointer, element, listeners, calls, fire, click, names: () => calls.map(([name]) => name) }
  }

  it('should tell a press that hardly moves as a click, where it was pressed', () => {
    const { fire, calls, element } = page()
    fire('pointerdown', 10, 20)
    fire('pointermove', 12, 21)
    fire('pointerup', 12, 21)
    expect(calls).toEqual([['click', { x: 10, y: 20, button: 0 }]])
    expect(element.setPointerCapture).toHaveBeenCalledWith(1)
    expect(element.style.touchAction).toBe('none')
  })

  it('should tell a second click soon and near as a double click, and a third as a click', () => {
    const { click, names } = page()
    click(10, 10, 1000)
    click(12, 10, 1300)
    click(12, 10, 1500)
    expect(names()).toEqual(['click', 'doubleClick', 'click'])
  })

  it('should not tell one late, far or by another button as a double click', () => {
    const { click, names } = page()
    click(10, 10, 1000)
    click(10, 10, 1500)
    click(90, 10, 1600)
    click(90, 10, 1700, { button: 2 })
    expect(names()).toEqual(['click', 'click', 'click', 'click'])
  })

  it('should tell a press that moves as a drag from where it was pressed', () => {
    const { fire, calls, pointer } = page()
    fire('pointerdown', 10, 10, { button: 2 })
    fire('pointermove', 20, 10, { button: -1 })
    expect(pointer.dragging).toBe(true)
    fire('pointermove', 25, 14, { button: -1 })
    fire('pointerup', 25, 14, { button: 2 })
    expect(calls).toEqual([
      ['dragStart', { x: 10, y: 10, button: 2 }],
      ['drag', { x: 20, y: 10, dx: 10, dy: 0, button: 2 }],
      ['drag', { x: 25, y: 14, dx: 5, dy: 4, button: 2 }],
      ['dragEnd', { x: 25, y: 14, button: 2 }]
    ])
    expect(pointer.dragging).toBe(false)
  })

  it('should tell a move with nothing pressed', () => {
    const { fire, calls } = page()
    fire('pointermove', 5, 6)
    expect(calls).toEqual([['move', { x: 5, y: 6 }]])
  })

  it('should not tell a press the browser takes away as a click, and end its drag', () => {
    const { fire, names } = page()
    fire('pointerdown', 10, 10)
    fire('pointercancel', 10, 10)
    expect(names()).toEqual([])
    fire('pointerdown', 10, 10)
    fire('pointermove', 50, 10)
    fire('pointercancel', 50, 10)
    expect(names()).toEqual(['dragStart', 'drag', 'dragEnd'])
  })

  it('should drag by the middle of two fingers and zoom as they part', () => {
    const { fire, calls, names } = page()
    const finger = (pointerId: number) => ({ pointerId, pointerType: 'touch' })
    fire('pointerdown', 100, 100, finger(1))
    fire('pointerdown', 200, 100, finger(2))
    expect(calls).toEqual([['dragStart', { x: 150, y: 100, button: 0 }]])
    fire('pointermove', 300, 100, finger(2))
    expect(calls.slice(1)).toEqual([
      ['drag', { x: 200, y: 100, dx: 50, dy: 0, button: 0 }],
      ['zoom', { x: 200, y: 100, factor: 0.5 }]
    ])
    fire('pointerup', 300, 100, finger(2))
    expect(calls.at(-1)).toEqual(['dragStart', { x: 100, y: 100, button: 0 }])
    fire('pointerup', 100, 100, finger(1))
    expect(names()).toEqual(['dragStart', 'drag', 'zoom', 'dragStart', 'dragEnd'])
  })

  it('should zoom by the wheel as much in many small turns as in one large', () => {
    const { fire, calls } = page()
    const factor = () => calls.splice(0).reduce((all, [, e]) => all * (e as { factor: number }).factor, 1)
    const preventDefault = vi.fn()
    fire('wheel', 5, 6, { deltaY: 100, deltaMode: 0, preventDefault })
    expect(preventDefault).toHaveBeenCalled()
    expect(calls[0][1]).toMatchObject({ x: 5, y: 6 })
    const large = factor()
    expect(large).toBeCloseTo(Math.exp(0.15))
    for (let i = 0; i < 50; i++) fire('wheel', 5, 6, { deltaY: 2, deltaMode: 0 })
    expect(factor()).toBeCloseTo(large)
    fire('wheel', 5, 6, { deltaY: -3, deltaMode: 1 })
    expect(factor()).toBeCloseTo(Math.exp(-99 * 0.0015))
    fire('wheel', 5, 6, { deltaY: 5, deltaMode: 0, ctrlKey: true })
    expect(factor()).toBeCloseTo(Math.exp(30 * 0.0015))
    fire('wheel', 5, 6, { deltaY: 1, deltaMode: 2 })
    expect(factor()).toBeCloseTo(Math.exp(240 * 0.0015))
    fire('wheel', 5, 6, { deltaY: 0, deltaMode: 0 })
    expect(calls).toEqual([])
  })

  it('should stop listening, ending a drag', () => {
    const { pointer, fire, names, listeners } = page()
    fire('pointerdown', 10, 10)
    fire('pointermove', 50, 10)
    pointer.detach()
    expect(names()).toEqual(['dragStart', 'drag', 'dragEnd'])
    expect(Object.keys(listeners)).toEqual([])
  })
})
