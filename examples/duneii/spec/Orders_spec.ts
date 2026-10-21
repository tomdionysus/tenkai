import { describe, it, expect, vi } from 'vitest'
import { Orders } from '../src/Orders.ts'
import { OrderFeedback } from '../src/OrderFeedback.ts'
import { Battle } from '../src/Battle.ts'
import { GameClient } from '../../../index.ts'
import type { OrderFeedbackOptions } from '../src/OrderFeedback.ts'
import type { Player } from '../../../index.ts'
import type { DuneState, Order } from '../common/types.ts'
import { stub } from './support/stub.ts'

// A socket with the WebSocket's surface, open from the start, that records what is sent
const socket = () => ({ readyState: 1, sent: [] as unknown[], addEventListener () {}, send (text: string) { this.sent.push(JSON.parse(text)) } })

describe('Orders', () => {
  it('should send nothing before the page has connected, then commands with their feedback', () => {
    const client = new GameClient<DuneState, Order>({ name: 'player' })
    const feedback = { sent: vi.fn() }
    const orders = new Orders({ client, feedback: stub<OrderFeedback>(feedback) })
    orders.send(stub<Order>({ order: 'pause' }))
    expect(feedback.sent).not.toHaveBeenCalled()
    const s = socket()
    client.connect(s)
    client.player = stub<Player>({ number: 1 })
    orders.send({ order: 'pause', why: 'hint' })
    expect(s.sent[1]).toEqual({ order: 'pause', why: 'hint', type: 'command', tick: 0 })
    expect(feedback.sent).toHaveBeenCalledWith({ order: 'pause', why: 'hint' })
  })
})

describe('OrderFeedback', () => {
  const actions = stub<OrderFeedbackOptions['actions']>({ 0: { soundId: 1 }, 1: { soundId: 2 }, 5: { soundId: 2 } })
  const make = () => {
    const client = new GameClient<DuneState, Order>()
    client.state = stub<DuneState>({ units: { 9: { id: 9, x: 256 * 4, y: 256 * 3 } } })
    client.player = stub<Player>({ number: 1 })
    const sounds = { play: vi.fn() }
    const units = { blink: vi.fn() }
    return { sounds, units, feedback: new OrderFeedback({ sounds: stub<OrderFeedbackOptions['sounds']>(sounds), units: stub<OrderFeedbackOptions['units']>(units), actions, battle: new Battle({ client }) }) }
  }

  it('should play the action sound and blink the unit targeted', () => {
    const { sounds, units, feedback } = make()
    feedback.sent(stub<Order>({ order: 'action', action: 0, tile: 3 * 64 + 4 }))
    expect(sounds.play).toHaveBeenCalledWith(1)
    expect(units.blink).toHaveBeenCalledWith(9)
  })

  it('should not blink for a move or a harvest, nor for an order that is not an action', () => {
    const { sounds, units, feedback } = make()
    feedback.sent(stub<Order>({ order: 'action', action: 1, tile: 3 * 64 + 4 }))
    feedback.sent(stub<Order>({ order: 'action', action: 5, tile: 3 * 64 + 4 }))
    feedback.sent({ order: 'build', structure: 2 })
    expect(sounds.play).toHaveBeenCalledTimes(2)
    expect(units.blink).not.toHaveBeenCalled()
  })
})
