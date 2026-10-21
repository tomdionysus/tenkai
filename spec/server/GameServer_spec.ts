import { describe, it, expect, beforeEach } from 'vitest'
import { GameClient, GameState, Place } from '../../index.ts'
import { GameServer, LocalSocket } from '../../server.ts'
import type { Command, Fields, GameSnapshot, Player } from '../../server.ts'

// A counter agent's state: each player's count by their number
interface Counts {
  n: Record<number, number>
}

describe('GameServer, GameClient and LocalSocket', () => {
  // Messages wait in a queue until flushed, so the specs see exactly when each arrives
  const queue: Array<() => void> = []
  const schedule = (fn: () => void) => queue.push(fn)
  const flush = () => { while (queue.length) queue.shift()?.() }

  // Each player's counter goes up by their commands' `add` and, every tick, by what they hold (`hold`); a 'big'
  // event goes to a player passing 10
  const counters = () => ({
    n: {} as Counts['n'],
    tick (place: Place, commands: Command[]) {
      for (const c of commands) {
        const add = ((c.actions as Array<{ add?: number }> | undefined) || []).reduce((sum, a) => sum + (a.add || 0), 0) + ((c.hold as number | undefined) || 0)
        if (!add) continue
        this.n[c.player] = (this.n[c.player] || 0) + add
        if (this.n[c.player] > 10) place.emit({ name: 'big', to: { player: c.player } })
      }
    },
    snapshot () { return { n: Object.assign({}, this.n) } },
    restore (s: Counts) { this.n = s.n }
  })
  // A place whose actions reset a player's counter at once
  const place = (agent: ReturnType<typeof counters>) => Object.assign(new Place({ agents: [agent] }), {
    act (action: Fields, player: Player) {
      if (action.reset) agent.n[player.number] = 0
      return [{ name: 'reset' }]
    }
  })
  const game = (maxPlayers = 3) => {
    const agent = counters()
    const state = new GameState({ places: [place(agent)], maxPlayers })
    return { agent, state, server: new GameServer({ state }) }
  }

  beforeEach(() => { queue.length = 0 })

  it('should open later, not at once, with the WebSocket surface', () => {
    const { server } = game()
    const socket = new LocalSocket(server, { schedule })
    expect(socket.readyState).toEqual(LocalSocket.CONNECTING)
    expect(() => socket.send('x')).toThrow()
    let opened = false
    socket.onopen = () => { opened = true }
    flush()
    expect(opened).toBe(true)
    expect(socket.readyState).toEqual(1)
  })

  it('should welcome a client with its player and the state, then send a delta each tick', () => {
    const { server, agent } = game()
    const client = new GameClient<GameSnapshot>({ socket: new LocalSocket(server, { schedule }), name: 'Ann' })
    flush()
    expect(client.player).toEqual({ number: 1, name: 'Ann', place: 0 })
    expect(client.state?.places[0].agents[0]).toEqual({ n: {} })
    client.command({ add: 4 })
    flush()
    server.step()
    server.step()
    expect(agent.n).toEqual({ 1: 4 })
    flush()
    expect(client.tick).toEqual(2)
    expect(client.state?.places[0].agents[0]).toEqual({ n: { 1: 4 } })
    expect(client.previous?.places[0].agents[0]).toEqual({ n: { 1: 4 } })
    expect(client.state).toEqual(JSON.parse(JSON.stringify(server.state.snapshot())))
  })

  it('should give each player only their own events, and refuse a player past the limit', () => {
    const { server } = game(2)
    const a = new GameClient({ socket: new LocalSocket(server, { schedule }), name: 'a' })
    const b = new GameClient({ socket: new LocalSocket(server, { schedule }), name: 'b' })
    const c = new GameClient({ socket: new LocalSocket(server, { schedule }), name: 'c' })
    const got: { a: string[], b: string[] } = { a: [], b: [] }
    a.onEvent = (e) => got.a.push(e.name)
    b.onEvent = (e) => got.b.push(e.name)
    flush()
    expect(c.refused).toEqual('full')
    b.command({ add: 11 })
    a.command({ add: 1 })
    flush()
    server.step()
    flush()
    expect(got).toEqual({ a: [], b: ['big'] })
  })

  it('should give what a player holds to every tick until it changes', () => {
    const { server, agent } = game()
    const client = new GameClient({ socket: new LocalSocket(server, { schedule }), name: 'a' })
    flush()
    client.input({ hold: 2 })
    flush()
    server.step()
    server.step()
    client.input({ hold: 0 })
    flush()
    server.step()
    expect(agent.n).toEqual({ 1: 4 })
  })

  it('should do an action at once, and send the new state and its events straight after', () => {
    const { server, agent } = game()
    const client = new GameClient<GameSnapshot>({ socket: new LocalSocket(server, { schedule: (fn) => fn() }), name: 'a' })
    const got: string[] = []
    client.onEvent = (e) => got.push(e.name)
    client.input({ hold: 3 })
    server.step()
    expect(client.state?.places[0].agents[0]).toEqual({ n: { 1: 3 } })
    client.act({ reset: true })
    expect(agent.n).toEqual({ 1: 0 })
    expect(client.state?.places[0].agents[0]).toEqual({ n: { 1: 0 } })
    expect(client.tick).toEqual(1)
    expect(got).toEqual(['reset'])
  })

  it('should drop the player when the socket closes', () => {
    const { server, state } = game()
    const socket = new LocalSocket(server, { schedule })
    const client = new GameClient({ socket, name: 'a' })
    let closed: number | null = null
    client.onClose = (e) => { closed = e.code }
    flush()
    expect(state.players.length).toEqual(1)
    socket.close()
    flush()
    expect(state.players.length).toEqual(0)
    expect(closed).toEqual(1000)
    expect(socket.readyState).toEqual(LocalSocket.CLOSED)
  })

  it('should deliver on a new task by default', () => new Promise<void>((done) => {
    const { server } = game()
    const socket = new LocalSocket(server)
    const client = new GameClient({ socket, name: 'a' })
    expect(client.player).toBeNull()
    client.onWelcome = () => {
      expect(client.player?.number).toEqual(1)
      done()
    }
  }))
})
