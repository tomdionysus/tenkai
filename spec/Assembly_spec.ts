import { describe, it, expect, vi } from 'vitest'
import Assembly from '../lib/Assembly.ts'
import GameClient from '../lib/GameClient.ts'
import type GameEngine from '../lib/GameEngine.ts'
import type Page from '../lib/Page.ts'
import type ServerFinder from '../lib/ServerFinder.ts'
import { stub } from './helpers/spies.ts'

describe('Assembly', () => {
  interface FakeSocket {
    readyState: number
    sent: Array<{ type: string }>
    send (m: string): void
    addEventListener (): void
  }
  function fakeSocket (): FakeSocket {
    return { readyState: 1, sent: [], send (m) { this.sent.push(JSON.parse(m)) }, addEventListener () {} }
  }
  class Built extends Assembly {
    declare order: string[]

    async build (engine: GameEngine) {
      this.order = ['build ' + engine.name]
      const client = new GameClient({ name: 'ann' })
      return { client, play: {} }
    }

    wire (client: GameClient, address: string | null) { this.order.push('wire ' + address) }
  }

  it('should build, then find and join the server, wiring the client first', async () => {
    const page = { document: {}, reload: vi.fn() }
    const a = new Built({ page: stub<Page>(page), title: 'My server', server: 'ws://x' })
    const socket = fakeSocket()
    const finder = { find: async () => ({ socket, address: 'ws://found' }), lost: vi.fn().mockResolvedValue(undefined) }
    a.finder = () => stub<ServerFinder>(finder)
    const parts = await a.start(stub<GameEngine>({ name: 'engine' }))
    expect(parts.client?.connected).toBe(true)
    expect(socket.sent[0]).toEqual(expect.objectContaining({ type: 'join', name: 'ann' }))
    expect(a.order).toEqual(['build engine', 'wire ws://found'])
    expect(a.key).toEqual('my-server')
    await (parts.client?.onClose as () => Promise<void>)()
    expect(finder.lost).toHaveBeenCalledWith('ws://found')
    expect(page.reload).toHaveBeenCalled()
  })

  it('should join through a given socket without finding, and do nothing without a client', async () => {
    const socket = fakeSocket()
    const a = new Built({ socket })
    a.finder = () => { throw new Error('should not find') }
    await a.start(stub<GameEngine>({ name: 'e' }))
    expect(socket.sent[0].type).toEqual('join')
    expect(a.order).toEqual(['build e', 'wire null'])
    const none = new Assembly({})
    expect(await none.start(stub<GameEngine>({}))).toEqual({})
    expect(none.client).toBe(null)
  })
})
