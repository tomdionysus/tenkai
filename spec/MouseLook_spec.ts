import { describe, it, expect, vi } from 'vitest'
import type { Mock } from 'vitest'
import MouseLook from '../lib/MouseLook.ts'
import { stub } from './helpers/spies.ts'

describe('MouseLook', () => {
  type Listener = (e?: object) => void
  interface FakeDocument {
    pointerLockElement: object | null
    hidden: boolean
    hasFocus: () => boolean
    addEventListener: (type: string, fn: Listener) => void
    removeEventListener: (type: string) => void
    exitPointerLock: Mock
  }
  interface FakeElement {
    style: Record<string, string>
    requestPointerLock: Mock | null
  }
  function page () {
    const listeners: Record<string, Listener> = {}
    const doc: FakeDocument = {
      pointerLockElement: null,
      hidden: false,
      hasFocus: () => true,
      addEventListener: (type, fn) => { listeners[type] = fn },
      removeEventListener: (type) => { delete listeners[type] },
      exitPointerLock: vi.fn()
    }
    const win = { addEventListener: (type: string, fn: Listener) => { listeners['window:' + type] = fn }, removeEventListener: () => {} }
    const canvas: FakeElement = { style: {}, requestPointerLock: vi.fn().mockImplementation(() => { doc.pointerLockElement = canvas; listeners.pointerlockchange() }) }
    const fire = (type: string, e: object = {}) => listeners[type](Object.assign({ target: canvas, preventDefault: () => {} }, e))
    return { doc, win, canvas, fire, listeners }
  }

  it('should not turn until the game has the mouse, and take it on a click without firing', () => {
    const { doc, win, canvas, fire } = page()
    const mouse = new MouseLook({ elements: [stub<HTMLElement>(canvas)], document: stub<Document>(doc), window: stub<Window>(win) })
    fire('mousemove', { movementX: 5, movementY: 2 })
    expect(mouse.read()).toEqual({ dx: 0, dy: 0 })
    fire('mousedown', { button: 0 })
    expect(mouse.held).toBe(true)
    expect(mouse.locked).toBe(true)
    expect(canvas.requestPointerLock).toHaveBeenCalled()
    expect(mouse.buttons.left).toBe(false)
    fire('mousemove', { movementX: 5, movementY: 2 })
    fire('mousemove', { movementX: 1, movementY: -1 })
    expect(mouse.read()).toEqual({ dx: 6, dy: 1 })
    expect(mouse.read()).toEqual({ dx: 0, dy: 0 })
    fire('mousedown', { button: 0 })
    expect(mouse.buttons.left).toBe(true)
    fire('mouseup', { button: 0 })
    expect(mouse.buttons.left).toBe(false)
  })

  it('should have the mouse from the start when told, and let it go on Escape, blur or hiding', () => {
    const { doc, win, canvas, fire, listeners } = page()
    const mouse = new MouseLook({ elements: [stub<HTMLElement>(canvas)], document: stub<Document>(doc), window: stub<Window>(win), held: true, sensitivity: 2 })
    fire('mousemove', { movementX: 3, movementY: 0 })
    expect(mouse.read()).toEqual({ dx: 6, dy: 0 })
    fire('keydown', { key: 'w' })
    expect(mouse.locked).toBe(true)
    fire('keydown', { key: 'Escape' })
    expect(mouse.held).toBe(false)
    expect(doc.exitPointerLock).toHaveBeenCalled()
    mouse.take()
    listeners['window:blur']()
    expect(mouse.held).toBe(false)
    mouse.take()
    doc.hidden = true
    fire('visibilitychange')
    expect(mouse.held).toBe(false)
  })

  it('should turn over the game without the pointer while the page has the focus', () => {
    const { doc, win, canvas, fire } = page()
    canvas.requestPointerLock = null
    const mouse = new MouseLook({ elements: [stub<HTMLElement>(canvas)], document: stub<Document>(doc), window: stub<Window>(win), held: true })
    fire('mousemove', { movementX: 4, movementY: 4 })
    expect(mouse.read()).toEqual({ dx: 4, dy: 4 })
    fire('mousemove', { movementX: 4, movementY: 4, target: {} })
    expect(mouse.read()).toEqual({ dx: 0, dy: 0 })
    doc.hasFocus = () => false
    fire('mousemove', { movementX: 4, movementY: 4 })
    expect(mouse.read()).toEqual({ dx: 0, dy: 0 })
  })

  it('should ask for the pointer on the element that is shown', () => {
    const { doc, win, canvas, fire } = page()
    const other: FakeElement = { style: { visibility: 'hidden' }, requestPointerLock: vi.fn() }
    const mouse = new MouseLook({ elements: [stub<HTMLElement>(other), stub<HTMLElement>(canvas)], document: stub<Document>(doc), window: stub<Window>(win) })
    fire('mousedown', { button: 0, target: other })
    expect(other.requestPointerLock).not.toHaveBeenCalled()
    expect(canvas.requestPointerLock).toHaveBeenCalled()
    expect(mouse.locked).toBe(true)
  })
})
