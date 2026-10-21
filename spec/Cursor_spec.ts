import { describe, it, expect } from 'vitest'
import Cursor from '../lib/Cursor.ts'
import ContextMock2D from './mocks/ContextMock2D.ts'
import { stub } from './helpers/spies.ts'

describe('Cursor', () => {
  it('should draw a cursor with its hotspot at the mouse', () => {
    var cursor = new Cursor()
    var img = stub<HTMLImageElement>({})
    cursor.define('hand', img, 6, 2)
    var context = new ContextMock2D()
    cursor.draw(stub<CanvasRenderingContext2D>(context), 100.4, 50.6, 'hand')
    expect(context.drawImage).toHaveBeenCalledWith(img, 94, 49)
  })

  it('should draw nothing for an unknown cursor, a missing mouse, or when hidden', () => {
    var cursor = new Cursor()
    cursor.define('hand', stub<HTMLImageElement>({}), 0, 0)
    var context = new ContextMock2D()
    cursor.draw(stub<CanvasRenderingContext2D>(context), 10, 10, 'nope')
    cursor.draw(stub<CanvasRenderingContext2D>(context), undefined, 10, 'hand')
    cursor.hidden = true
    cursor.draw(stub<CanvasRenderingContext2D>(context), 10, 10, 'hand')
    expect(context.drawImage).not.toHaveBeenCalled()
  })
})

describe('Cursor hide and show', () => {
  it('should stay hidden until shown as many times as hidden', () => {
    const c = new Cursor()
    c.define('a', stub<HTMLImageElement>({ width: 1, height: 1 }))
    const ctx = new ContextMock2D()
    c.hide(); c.hide(); c.show()
    c.draw(stub<CanvasRenderingContext2D>(ctx), 1, 1, 'a')
    expect(ctx.drawImage).not.toHaveBeenCalled()
    c.show(); c.show()
    expect(c.hides).toBe(0)
    c.draw(stub<CanvasRenderingContext2D>(ctx), 1, 1, 'a')
    expect(ctx.drawImage).toHaveBeenCalled()
  })
})
