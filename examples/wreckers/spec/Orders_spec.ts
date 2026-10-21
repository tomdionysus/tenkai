import { describe, it, expect } from 'vitest'
import { Orders } from '../src/Orders.ts'
import type { SectorAction } from '../common/types.ts'

describe('Orders', () => {
  const setUp = () => {
    const sent: SectorAction[] = []
    const client = { act: (a: SectorAction) => { sent.push(a) } }
    return { orders: new Orders(() => client), sent }
  }

  it('should send each order in the shape the station takes', () => {
    const { orders, sent } = setUp()
    orders.key('quit')
    orders.key('slot', 3)
    orders.wake(1)
    orders.leave()
    orders.waitRelease()
    orders.window(640, 400, 120, 96)
    orders.slider('y', 50)
    orders.commission(2, 4)
    orders.mode({ menu: true })
    orders.letterDone()
    orders.over()
    orders.newGame()
    orders.test('battlepod')
    expect(sent).toEqual([
      { key: 'quit' }, { key: 'slot', n: 3 }, { wake: 1 }, { leave: true }, { waitRelease: true },
      { window: { width: 640, height: 400, focusX: 120, focusY: 96 } }, { slider: 'y', y: 50 },
      { commission: { port: 2, type: 4 } }, { mode: { menu: true } }, { letterDone: true }, { over: true },
      { newGame: true }, { test: 'battlepod' }
    ])
  })

  it('should drop an order before the server is found', () => {
    const orders = new Orders(() => null)
    expect(() => orders.key('quit')).not.toThrow()
  })
})
