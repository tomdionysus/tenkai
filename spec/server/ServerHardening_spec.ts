import { describe, it, expect } from 'vitest'
import { GameState, Place } from '../../index.ts'
import { GameServer, TickClock, WebSocketConnection, Logger } from '../../server.ts'
import type { Command, Fields, Frame, GameEvent, GameServerOptions, Player, ServedGame, Timers, WebSocketConnectionOptions } from '../../server.ts'
import type { Socket } from 'net'
import { EventEmitter } from 'events'
import zlib from 'zlib'
import { stub } from '../helpers/spies.ts'

// What a client is sent, as far as these specs look into it: a tick's patch, walked key by key, and its events
interface PatchWalk {
  __patch: Record<string, PatchWalk>
  __value: unknown
}
interface SentTick {
  delta: PatchWalk
  events: GameEvent[]
}

// A log that keeps its lines
const memoryLog = () => {
  const lines: string[] = []
  return { lines, log: new Logger({ out: { write: (t: string) => lines.push(t.trim()) }, level: 'debug', quiet: 0 }) }
}

describe('server TickClock', () => {
  // A clock with a hand-moved time and timers that run when told
  const harness = () => {
    let time = 0
    const due: Array<{ fn: () => void, at: number }> = []
    const timers = stub<Timers>({
      setTimeout: (fn: () => void, ms: number) => { due.push({ fn, at: time + ms }); return due.length },
      clearTimeout: () => { due.length = 0 }
    })
    const run = (ms: number) => {
      time += ms
      for (;;) {
        const i = due.findIndex((d) => d.at <= time)
        if (i < 0) return
        due.splice(i, 1)[0].fn()
      }
    }
    return { timers, run, now: () => time, spend: (ms: number) => { time += ms } }
  }

  it('should tick on time, without drift', () => {
    const h = harness()
    let ticks = 0
    const clock = new TickClock({ tickTime: 0.1, tick: () => ticks++, now: h.now, timers: h.timers })
    clock.start()
    for (let i = 0; i < 10; i++) h.run(100)
    expect(ticks).toBe(10)
    expect(clock.stats.dropped).toBe(0)
  })

  it('should catch up at most a few ticks at once and let the rest go', () => {
    const h = harness()
    let ticks = 0
    const { log, lines } = memoryLog()
    const clock = new TickClock({ tickTime: 0.1, tick: () => ticks++, catchUp: 4, now: h.now, timers: h.timers, log })
    clock.start()
    // The process stalls for a second: four of the ten ticks due are run, five let go, and the one due now runs
    h.run(1000)
    expect(ticks).toBe(5)
    expect(clock.stats.dropped).toBe(5)
    expect(lines.some((l) => l.includes('let go'))).toBe(true)
    h.run(100)
    expect(ticks).toBe(6)
  })

  it('should time its ticks and count the slow ones', () => {
    const h = harness()
    const clock = new TickClock({ tickTime: 0.1, tick: () => h.spend(80), now: h.now, timers: h.timers })
    clock.start()
    h.run(100)
    expect(clock.stats.lastMs).toBe(80)
    expect(clock.stats.slow).toBe(1)
    clock.stop()
    expect(clock.running).toBe(false)
  })
})

describe('GameServer hardening', () => {
  const counter = () => ({
    n: 0,
    fail: false,
    tick (place: Place, commands: Command[]) {
      if (this.fail) throw new Error('broken')
      for (const c of commands) this.n += (c.add as number | undefined) || 0
      if (this.n > 0) place.emit({ name: 'counted' })
    },
    snapshot () { return { n: this.n } },
    restore (s: { n: number }) { this.n = s.n }
  })
  const setUp = (options: Partial<GameServerOptions<GameState>> = {}) => {
    const agent = counter()
    const place = Object.assign(new Place({ agents: [agent] }), { act: () => [{ name: 'acted' }] })
    const { log, lines } = memoryLog()
    const server = new GameServer(Object.assign({ state: new GameState({ places: [place], maxPlayers: 3 }), log }, options))
    const sent: SentTick[] = []
    let accept = true
    const c = server.connect((text) => { if (!accept) return false; sent.push(JSON.parse(text)); return true })
    server.receive(c, JSON.stringify({ type: 'join', name: 'a' }))
    return { agent, server, c, sent, lines, block: (v: boolean) => { accept = !v } }
  }

  it('should drop messages that are not the protocol\'s, and go on', () => {
    const { server, c, lines } = setUp()
    server.receive(c, 'not json')
    server.receive(c, 'null')
    server.receive(c, '{"type": 4}')
    server.receive(c, JSON.stringify({ type: 'act', action: 'x' }))
    server.receive(c, JSON.stringify({ type: 'input', input: 7 }))
    expect(lines.filter((l) => l.includes('dropped')).length).toBe(4)
    expect(c.input).toEqual({})
  })

  it('should cap a connection\'s queued commands and its actions a second', () => {
    let time = 0
    const { server, c } = setUp({ maxPending: 3, actsPerSecond: 2, now: () => time })
    for (let i = 0; i < 10; i++) server.receive(c, JSON.stringify({ type: 'command', tick: 1000, add: 1 }))
    expect(c.pending.length).toBe(3)
    const acts: Fields[] = []
    server.state.act = (p, a) => { acts.push(a); return [] }
    for (let i = 0; i < 5; i++) server.receive(c, JSON.stringify({ type: 'act', action: { i } }))
    expect(acts.length).toBe(2)
    time += 1000
    server.receive(c, JSON.stringify({ type: 'act', action: { i: 9 } }))
    expect(acts.length).toBe(3)
  })

  it('should log a tick that fails and run the next', () => {
    const { server, agent, lines } = setUp()
    agent.fail = true
    expect(() => server.step()).not.toThrow()
    expect(lines.some((l) => l.includes('tick 0 failed'))).toBe(true)
    agent.fail = false
    server.step()
    expect(server.state.ticks).toBe(1)
  })

  it('should not send a client that is not keeping up, then catch it up from the last view it was sent', () => {
    const { server, c, sent, block } = setUp()
    server.receive(c, JSON.stringify({ type: 'input', input: { add: 1 } }))
    block(true)
    server.step()
    server.step()
    expect(sent.length).toBe(1)
    block(false)
    server.step()
    const caughtUp = sent[1]
    expect(caughtUp.delta.__patch.places.__patch[0].__patch.agents.__patch[0].__patch.n.__value).toBe(3)
    // The events it missed come with it
    expect(caughtUp.events.map((e) => e.name)).toEqual(['counted', 'counted', 'counted'])
  })

  it('should share one snapshot among the players\' views', () => {
    const { server } = setUp()
    const b = server.connect(() => true)
    server.receive(b, JSON.stringify({ type: 'join', name: 'b' }))
    let snapshots = 0
    const snapshot = server.state.snapshot.bind(server.state)
    server.state.snapshot = () => { snapshots++; return snapshot() }
    server.step()
    expect(snapshots).toBe(1)
  })

  it('should forget a connection that has gone, and ignore its messages', () => {
    const { server, c } = setUp()
    server.disconnect(c)
    expect(server.connections.size).toBe(0)
    expect(server.state.players.length).toBe(0)
    server.receive(c, JSON.stringify({ type: 'join', name: 'again' }))
    expect(server.state.players.length).toBe(0)
  })
})

describe('WebSocketConnection limits', () => {
  // A socket that records what is written
  const fakeSocket = () => Object.assign(new EventEmitter(), {
    written: [] as Buffer[],
    writableLength: 0,
    writable: true,
    destroyed: false,
    setNoDelay () {},
    write (b: Buffer) { this.written.push(b) },
    end () { this.writable = false },
    destroy () { this.destroyed = true }
  })
  const frame = (payload: Buffer, { masked = true, opcode = 1 }: { masked?: boolean, opcode?: number } = {}) => {
    const n = payload.length
    const head = n < 126 ? Buffer.from([0x80 | opcode, (masked ? 0x80 : 0) | n]) : Buffer.from([0x80 | opcode, (masked ? 0x80 : 0) | 126, n >> 8, n & 255])
    if (!masked) return Buffer.concat([head, payload])
    const mask = Buffer.from([9, 8, 7, 6])
    const body = Buffer.from(payload)
    for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3]
    return Buffer.concat([head, mask, body])
  }
  const closeCode = (socket: ReturnType<typeof fakeSocket>) => {
    const f = socket.written.map((b) => WebSocketConnection.frame(b)).find((f): f is Frame => !!f && !f.error && f.opcode === 8)
    return f ? f.payload.readUInt16BE(0) : null
  }
  const open = (options: Partial<WebSocketConnectionOptions> = {}) => {
    const socket = fakeSocket()
    const got: string[] = []
    let closed = 0
    const c = new WebSocketConnection(Object.assign({ socket: stub<Socket>(socket), onMessage: (t: string) => got.push(t), onClose: () => closed++ }, options))
    return { socket, c, got, closed: () => closed }
  }

  it('should take whole messages, split or fragmented, and keep no chunk it was given', () => {
    const { socket, got } = open()
    const f = frame(Buffer.from('hello'))
    socket.emit('data', f.subarray(0, 3))
    socket.emit('data', f.subarray(3))
    expect(got).toEqual(['hello'])
  })

  it('should close on a message too large, or an unmasked frame', () => {
    const big = open({ maxMessage: 10 })
    big.socket.emit('data', frame(Buffer.alloc(20, 'x')))
    expect(closeCode(big.socket)).toBe(1009)
    expect(big.closed()).toBe(1)
    const bare = open()
    bare.socket.emit('data', frame(Buffer.from('hi'), { masked: false }))
    expect(closeCode(bare.socket)).toBe(1002)
  })

  it('should not send while the client is not reading, and close it if it stays stuck', () => {
    let time = 0
    const { socket, c, closed } = open({ highWater: 100, stuckFor: 1000, now: () => time })
    expect(c.send('a')).toBe(true)
    socket.writableLength = 500
    expect(c.send('b')).toBe(false)
    time += 500
    expect(c.send('c')).toBe(false)
    expect(closed()).toBe(0)
    time += 600
    c.send('d')
    expect(closeCode(socket)).toBe(1013)
    expect(closed()).toBe(1)
  })

  // A client's compressed message: deflated, its sync tail left off, RSV1 set
  const packed = (text: string) => {
    const z = zlib.deflateRawSync(Buffer.from(text), { finishFlush: zlib.constants.Z_SYNC_FLUSH })
    const f = frame(z.subarray(0, z.length - 4))
    f[0] |= 0x40
    return f
  }

  it('should compress what it sends and inflate what it is sent, with deflate agreed', () => {
    const { socket, c, got } = open({ deflate: true })
    socket.emit('data', packed('{"type":"input","input":{"up":true}}'))
    expect(got).toEqual(['{"type":"input","input":{"up":true}}'])
    const text = JSON.stringify({ type: 'tick', delta: 'x'.repeat(5000) })
    c.send(text)
    const f = WebSocketConnection.frame(socket.written[socket.written.length - 1]) as Frame
    expect(f.rsv & 4).toBe(4)
    expect(f.payload.length).toBeLessThan(200)
    expect(zlib.inflateRawSync(Buffer.concat([f.payload, Buffer.from([0, 0, 0xff, 0xff])]), { finishFlush: zlib.constants.Z_SYNC_FLUSH }).toString()).toBe(text)
    // Short messages go as they are
    c.send('{"a":1}')
    expect((WebSocketConnection.frame(socket.written[socket.written.length - 1]) as Frame).rsv).toBe(0)
  })

  it('should refuse a compressed message without deflate, and one that inflates too large', () => {
    const plain = open()
    plain.socket.emit('data', packed('hello'))
    expect(closeCode(plain.socket)).toBe(1002)
    const bomb = open({ deflate: true, maxMessage: 1000 })
    bomb.socket.emit('data', packed('x'.repeat(100000)))
    expect(closeCode(bomb.socket)).toBe(1009)
    expect(bomb.got).toEqual([])
  })

  it('should close a client the heartbeat has not heard from', () => {
    let time = 0
    const { socket, c, closed } = open({ now: () => time })
    expect(c.alive(1000)).toBe(true)
    time += 500
    socket.emit('data', frame(Buffer.alloc(0), { opcode: 0xa }))
    time += 800
    expect(c.alive(1000)).toBe(true)
    time += 1100
    expect(c.alive(1000)).toBe(false)
    expect(closed()).toBe(1)
  })
})

describe('server Logger', () => {
  it('should count repeats rather than write each', () => {
    let time = 0
    const lines: string[] = []
    const log = new Logger({ out: { write: (t: string) => lines.push(t.trim()) }, now: () => new Date(time), quiet: 1000 })
    log.warn('same')
    log.warn('same')
    log.warn('same')
    log.debug('hidden')
    time += 2000
    log.warn('same')
    expect(lines.length).toBe(3)
    expect(lines[1]).toContain('2 more like the next')
  })
})

describe('GameServer input hook', () => {
  it('should give a state with input each message as it arrives, and keep it for the ticks', () => {
    const seen: unknown[] = []
    const state = stub<ServedGame>({ ticks: 0, players: [], join: () => ({ number: 1, name: 'a' }), view: () => ({}), input: (player: Player, fields: Fields) => seen.push([player.number, fields]) })
    const server = new GameServer({ state })
    const c = server.connect(() => true)
    server.receive(c, JSON.stringify({ type: 'join', name: 'a' }))
    server.receive(c, JSON.stringify({ type: 'input', input: { fire: true } }))
    expect(seen).toEqual([[1, { fire: true }]])
    expect(c.input).toEqual({ fire: true })
  })
})
