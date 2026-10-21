import { describe, it, expect, vi } from 'vitest'
import GameClient from '../lib/GameClient.ts'
import type { ClientSocket, SocketEventMap } from '../lib/GameClient.ts'

interface FakeSocket extends ClientSocket {
  sent: Array<Record<string, unknown>>
  deliver (message: unknown): void
}

function socket (): FakeSocket {
  const listeners: { [K in keyof SocketEventMap]?: (event: SocketEventMap[K]) => void } = {}
  return {
    readyState: 1,
    sent: [],
    addEventListener: <K extends keyof SocketEventMap>(name: K, fn: (event: SocketEventMap[K]) => void) => { listeners[name] = fn as typeof listeners[K] },
    send (text: string) { this.sent.push(JSON.parse(text)) },
    deliver: (message: unknown) => listeners.message?.({ data: JSON.stringify(message) })
  }
}

describe('GameClient', () => {

  it('should join when given its socket, and keep the state it is sent', () => {
    const s = socket()
    const welcomed = vi.fn()
    const client = new GameClient({ socket: s, name: 'Ann', wish: 'red', onWelcome: welcomed })
    expect(s.sent).toEqual([{ type: 'join', name: 'Ann', wish: 'red' }])
    s.deliver({ type: 'welcome', player: { number: 1 }, tick: 5, state: { a: 1 } })
    expect(client.player).toEqual({ number: 1 })
    expect(client.state).toEqual({ a: 1 })
    expect(welcomed).toHaveBeenCalledWith(client)
    client.command({ order: 'go' })
    expect(s.sent[1]).toEqual({ order: 'go', type: 'command', tick: 5 })
  })

  it('should be made before its socket, holding no state and sending nothing until connected', () => {
    const client = new GameClient({ name: 'Ann' })
    expect(client.connected).toBe(false)
    expect(client.state).toBeNull()
    expect(client.player).toBeNull()
    expect(client.fraction()).toEqual(1)
    expect(() => { client.command({ order: 'go' }); client.input({ up: true }); client.act({}); client.leave() }).not.toThrow()
    const s = socket()
    client.connect(s)
    expect(client.connected).toBe(true)
    expect(s.sent).toEqual([{ type: 'join', name: 'Ann' }])
    s.deliver({ type: 'welcome', player: { number: 2 }, tick: 0, state: { b: 2 } })
    expect(client.state).toEqual({ b: 2 })
  })
})

describe('GameClient sequence', () => {
  it('should number each change of input when asked', () => {
    const s = socket()
    const client = new GameClient({ socket: s, name: 'Ann', sequence: true })
    s.deliver({ type: 'welcome', player: { number: 1, name: 'Ann' }, tick: 0, state: {} })
    client.input({ up: true })
    client.input({ up: true })
    client.input({ up: false })
    const inputs = s.sent.filter((m) => m.type === 'input').map((m) => m.input)
    expect(inputs).toEqual([{ up: true, seq: 1 }, { up: false, seq: 2 }])
  })
})
