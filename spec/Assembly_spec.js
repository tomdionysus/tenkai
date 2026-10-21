import { describe, it, expect, vi } from 'vitest'
import Assembly from '../lib/Assembly.js'
import GameClient from '../lib/GameClient.js'

describe('Assembly', () => {
  function fakeSocket () {
    return { readyState: 1, sent: [], send (m) { this.sent.push(JSON.parse(m)) }, addEventListener () {} }
  }
  class Built extends Assembly {
    async build (engine) {
      this.order = ['build ' + engine.name]
      const client = new GameClient({ name: 'ann' })
      return { client, play: {} }
    }

    wire (client, address) { this.order.push('wire ' + address) }
  }

  it('should build, then find and join the server, wiring the client first', async () => {
    const a = new Built({ page: { document: {}, reload: vi.fn() }, title: 'My server', server: 'ws://x' })
    const socket = fakeSocket()
    const finder = { find: async () => ({ socket, address: 'ws://found' }), lost: vi.fn().mockResolvedValue() }
    a.finder = () => finder
    const parts = await a.start({ name: 'engine' })
    expect(parts.client.connected).toBe(true)
    expect(socket.sent[0]).toEqual(expect.objectContaining({ type: 'join', name: 'ann' }))
    expect(a.order).toEqual(['build engine', 'wire ws://found'])
    expect(a.key).toEqual('my-server')
    await parts.client.onClose()
    expect(finder.lost).toHaveBeenCalledWith('ws://found')
    expect(a.page.reload).toHaveBeenCalled()
  })

  it('should join through a given socket without finding, and do nothing without a client', async () => {
    const socket = fakeSocket()
    const a = new Built({ socket })
    a.finder = () => { throw new Error('should not find') }
    await a.start({ name: 'e' })
    expect(socket.sent[0].type).toEqual('join')
    expect(a.order).toEqual(['build e', 'wire null'])
    const none = new Assembly({})
    expect(await none.start({})).toEqual({})
    expect(none.client).toBe(null)
  })
})
