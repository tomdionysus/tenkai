import { describe, it, expect, vi, beforeEach } from 'vitest'
import Input from '../lib/Input.ts'
import { stub } from './helpers/spies.ts'

describe('Input', () => {
  var input: Input, listeners: Record<string, (e?: unknown) => void>
  beforeEach(() => {
    listeners = {}
    var target = stub<EventTarget>({ addEventListener: (name: string, fn: (e?: unknown) => void) => { listeners[name] = fn } })
    input = new Input({ target, bindings: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight'], fire: ['Space'] } })
  })

  var key = (type: string, code: string, extra = {}) => {
    var e = Object.assign({ code, preventDefault: vi.fn() }, extra)
    listeners[type](e)
    return e
  }

  it('should report held actions from any of their keys', () => {
    key('keydown', 'KeyA')
    input.beginStep()
    expect(input.down('left')).toBe(true)
    key('keyup', 'KeyA')
    input.beginStep()
    expect(input.down('left')).toBe(false)
  })

  it('should let one key be in several actions', () => {
    input.bind({ space: ['Space'] })
    key('keydown', 'Space')
    input.beginStep()
    expect(input.pressed('fire')).toBe(true)
    expect(input.pressed('space')).toBe(true)
    key('keyup', 'Space')
    input.beginStep()
    expect(input.released('fire')).toBe(true)
    expect(input.released('space')).toBe(true)
  })

  it('should say whether any key went down or came up, bound or not', () => {
    input.beginStep()
    expect(input.pressedAny()).toBe(false)
    key('keydown', 'KeyQ')
    input.beginStep()
    expect(input.pressedAny()).toBe(true)
    expect(input.releasedAny()).toBe(false)
    key('keyup', 'KeyQ')
    input.beginStep()
    expect(input.pressedAny()).toBe(false)
    expect(input.releasedAny()).toBe(true)
  })

  it('should prevent the default action of bound keys only', () => {
    expect(key('keydown', 'Space').preventDefault).toHaveBeenCalled()
    expect(key('keydown', 'KeyQ').preventDefault).not.toHaveBeenCalled()
  })

  it('should report presses and releases for one step', () => {
    key('keydown', 'Space')
    input.beginStep()
    expect(input.pressed('fire')).toBe(true)
    input.beginStep()
    expect(input.pressed('fire')).toBe(false)
    expect(input.down('fire')).toBe(true)
    key('keyup', 'Space')
    input.beginStep()
    expect(input.released('fire')).toBe(true)
  })

  it('should not count key repeat as a press', () => {
    key('keydown', 'Space')
    input.beginStep()
    key('keydown', 'Space', { repeat: true })
    input.beginStep()
    expect(input.pressed('fire')).toBe(false)
  })

  it('should catch a tap that starts and ends between steps', () => {
    key('keydown', 'Space')
    key('keyup', 'Space')
    input.beginStep()
    expect(input.pressed('fire')).toBe(true)
    expect(input.released('fire')).toBe(true)
    expect(input.down('fire')).toBe(false)
  })

  it('should answer for unbound keys by code', () => {
    key('keydown', 'KeyQ')
    input.beginStep()
    expect(input.down('KeyQ')).toBe(true)
  })

  it('should give the most recently pressed of several held actions', () => {
    key('keydown', 'ArrowLeft')
    key('keydown', 'ArrowRight')
    expect(input.latest('left', 'right')).toEqual('right')
    key('keyup', 'ArrowRight')
    expect(input.latest('left', 'right')).toEqual('left')
    key('keyup', 'ArrowLeft')
    expect(input.latest('left', 'right')).toBeNull()
  })

  it('should give an axis from opposing actions', () => {
    key('keydown', 'ArrowRight')
    expect(input.axis('left', 'right')).toEqual(1)
    key('keydown', 'ArrowLeft')
    expect(input.axis('left', 'right')).toEqual(0)
  })

  it('should detect a double tap within the window', () => {
    key('keydown', 'ArrowRight')
    key('keyup', 'ArrowRight')
    input.beginStep()
    expect(input.doubleTapped('right')).toBe(false)
    for (var i = 0; i < 5; i++) input.beginStep()
    key('keydown', 'ArrowRight')
    input.beginStep()
    expect(input.doubleTapped('right')).toBe(true)
  })

  it('should not count presses too far apart as a double tap', () => {
    key('keydown', 'ArrowRight')
    key('keyup', 'ArrowRight')
    input.beginStep()
    for (var i = 0; i < 20; i++) input.beginStep()
    key('keydown', 'ArrowRight')
    input.beginStep()
    expect(input.doubleTapped('right')).toBe(false)
  })

  it('should release everything when the window loses focus', () => {
    key('keydown', 'ArrowRight')
    listeners.blur()
    input.beginStep()
    expect(input.down('right')).toBe(false)
    expect(input.released('right')).toBe(true)
  })

  it('should add keys to an action, and list them all', () => {
    input.bind({ fire: ['Space', 'KeyF'] })
    expect(input.bindings.fire).toEqual(['Space', 'KeyF'])
    key('keydown', 'KeyF')
    expect(input.down('fire')).toBe(true)
  })

  it('should take a key from an action, and leave its others and the key\'s other actions', () => {
    input.bind({ jump: ['KeyA'] }).unbind('left', ['KeyA'])
    expect(input.bindings.left).toEqual(['ArrowLeft'])
    key('keydown', 'KeyA')
    expect([input.down('left'), input.down('jump')]).toEqual([false, true])
    key('keydown', 'ArrowLeft')
    expect(input.down('left')).toBe(true)
  })

  it('should take every key from an action, which is then the browser\'s and asked about by its code', () => {
    input.unbind('fire')
    expect(input.bindings).not.toHaveProperty('fire')
    expect(key('keydown', 'Space').preventDefault).not.toHaveBeenCalled()
    expect([input.down('fire'), input.down('Space')]).toEqual([false, true])
    input.unbind('nothing').unbind('right', ['KeyQ'])
    expect(input.bindings.right).toEqual(['ArrowRight'])
  })

  it('should let go of an action whose held key is taken, unless another is held', () => {
    key('keydown', 'ArrowLeft')
    key('keydown', 'KeyA')
    input.beginStep()
    input.unbind('left', ['KeyA'])
    input.beginStep()
    expect(input.down('left')).toBe(true)
    input.unbind('left')
    input.beginStep()
    expect([input.down('left'), input.released('left')]).toEqual([false, true])
  })

  it('should give a key to an action while it is held, as the player chooses it, from its next press', () => {
    key('keydown', 'KeyQ')
    input.unbind('fire').bind({ fire: ['KeyQ'] })
    expect([input.down('fire'), input.down('KeyQ')]).toEqual([false, false])
    key('keyup', 'KeyQ')
    input.beginStep()
    key('keydown', 'KeyQ')
    input.beginStep()
    expect(input.pressed('fire')).toBe(true)
  })

  it('should take input fed by hand', () => {
    input.keyDown({ code: 'Space' })
    input.beginStep()
    expect(input.pressed('fire')).toBe(true)
  })
})
