import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GameState } from '../../../index.ts'
import type { Command, Fields, GameEvent, GameSnapshot, Place, Player } from '../../../index.ts'

// A place that keeps the commands it was given and raises an event for each
class FakePlace {
  declare name: string
  declare given: Command[][]
  declare count: number
  declare act?: (action: Fields, player: Player) => GameEvent[] | undefined

  constructor (name: string) {
    this.name = name
    this.given = []
    this.count = 0
  }

  tick (commands: Command[]): GameEvent[] {
    this.given.push(commands)
    this.count++
    return commands.map((c) => ({ name: this.name, data: c.player }))
  }

  snapshot (): { count: number } { return { count: this.count } }
  restore (s: { count: number }): void { this.count = s.count }
}

describe('GameState', () => {
  let a: FakePlace
  let b: FakePlace
  let state: GameState
  // The fake places stand in for Tenkai's
  const places = (...p: FakePlace[]): Place[] => p as unknown as Place[]

  beforeEach(() => {
    a = new FakePlace('a')
    b = new FakePlace('b')
    state = new GameState({ places: places(a, b), maxPlayers: 3 })
  })

  describe('constructor', () => {
    it('should default to no places and one player', () => {
      const s = new GameState()
      expect(s.places).toEqual([])
      expect(s.maxPlayers).toBe(1)
      expect(s.ticks).toBe(0)
    })

    it('should keep its own list of the places', () => {
      const given = places(a)
      const s = new GameState({ places: given })
      given.push(...places(b))
      expect(s.places).toEqual([a])
    })
  })

  describe('join', () => {
    it('should number players from 1 in the first place, named when no name is given', () => {
      expect(state.join('Ann')).toEqual({ number: 1, name: 'Ann', place: 0 })
      expect(state.join('')).toEqual({ number: 2, name: 'Player 2', place: 0 })
    })

    it('should refuse a player when the game is full', () => {
      state.join(''); state.join(''); state.join('')
      expect(state.join('late')).toBe(null)
      expect(state.players.length).toBe(3)
    })

    it('should give the lowest free number and keep the players in order', () => {
      state.join(''); state.join(''); state.join('')
      state.leave(2)
      expect(state.join('again')!.number).toBe(2)
      expect(state.players.map((p) => p.number)).toEqual([1, 2, 3])
    })

    it('should refuse a player its joined hook refuses, with the wish given', () => {
      const wishes: unknown[] = []
      state.joined = (player: Player, wish: unknown) => { wishes.push(wish); return wish !== 'no' }
      expect(state.join('x', 'no')).toBe(null)
      expect(state.join('y', 'yes')!.number).toBe(1)
      expect(wishes).toEqual(['no', 'yes'])
    })
  })

  describe('leave', () => {
    it('should remove the player and call left', () => {
      const p = state.join('Ann')
      const left: Player[] = []
      state.left = (player: Player) => { left.push(player) }
      state.leave(1)
      expect(state.players).toEqual([])
      expect(left).toEqual([p])
    })

    it('should ignore a player not in the game', () => {
      vi.spyOn(state, 'left').mockImplementation(() => {})
      state.leave(9)
      expect(state.left).not.toHaveBeenCalled()
    })
  })

  describe('tick', () => {
    it('should give each place its own players\' commands, in player order, and mark the events with the place', () => {
      state.join(''); state.join(''); state.join('')
      state.player(3)!.place = 1
      const events = state.tick([{ player: 2 }, { player: 3 }, { player: 1 }, { player: 9 }])
      expect(a.given).toEqual([[{ player: 1 }, { player: 2 }]])
      expect(b.given).toEqual([[{ player: 3 }]])
      expect(events).toEqual([{ place: 0, name: 'a', data: 1 }, { place: 0, name: 'a', data: 2 }, { place: 1, name: 'b', data: 3 }])
      expect(state.ticks).toBe(1)
    })

    it('should pass the events to the rules', () => {
      state.join('')
      const seen: GameEvent[] = []
      state.rules = (events: GameEvent[]) => { seen.push(...events) }
      state.tick([{ player: 1 }])
      expect(seen).toEqual([{ place: 0, name: 'a', data: 1 }])
    })
  })

  describe('isFor', () => {
    const player = { number: 2, name: '', place: 1 }

    it('should give an event with no address to everyone in its place, or everywhere', () => {
      expect(state.isFor({ name: '' }, player)).toBe(true)
      expect(state.isFor({ name: '', place: 1 }, player)).toBe(true)
      expect(state.isFor({ name: '', place: 0 }, player)).toBe(false)
      expect(state.isFor({ name: '', place: 0, everywhere: true }, player)).toBe(true)
    })

    it('should give an event to a player or a place it is addressed to', () => {
      expect(state.isFor({ name: '', to: { player: 2 } }, player)).toBe(true)
      expect(state.isFor({ name: '', to: { player: 1 } }, player)).toBe(false)
      expect(state.isFor({ name: '', to: { place: 1 } }, player)).toBe(true)
      expect(state.isFor({ name: '', to: { place: 0 } }, player)).toBe(false)
      expect(state.isFor({ name: '', to: {} }, player)).toBe(true)
    })
  })

  describe('snapshot and restore', () => {
    it('should give the ticks, copies of the players and the places\' snapshots', () => {
      const p = state.join('Ann')!
      state.tick()
      const s = state.snapshot()
      expect(s).toEqual({ ticks: 1, players: [{ number: 1, name: 'Ann', place: 0 }], places: [{ count: 1 }, { count: 1 }] })
      p.name = 'Bob'
      expect(s.players[0].name).toBe('Ann')
    })

    it('should put the state back as a snapshot says', () => {
      state.join('Ann')
      const s = state.snapshot()
      state.tick()
      state.join('Bob')
      state.restore(s)
      expect(state.ticks).toBe(0)
      expect(state.players.map((p) => p.name)).toEqual(['Ann'])
      expect(a.count).toBe(0)
    })
  })

  describe('act', () => {
    it('should give the action to the player\'s place and mark its events', () => {
      // An action here is a name, as the place takes it
      const jump = 'jump' as unknown as Fields
      a.act = (action, player) => [{ name: action as unknown as string, data: player.number }]
      const p = state.join('')!
      expect(state.act(p, jump)).toEqual([{ place: 0, name: 'jump', data: 1 }])
    })

    it('should give nothing when the place does not act or gives nothing', () => {
      const jump = 'jump' as unknown as Fields
      const p = state.join('')!
      expect(state.act(p, jump)).toEqual([])
      a.act = () => undefined
      expect(state.act(p, jump)).toEqual([])
      expect(state.act({ number: 1, name: '', place: 7 }, jump)).toEqual([])
    })
  })

  describe('view', () => {
    it('should send a player the whole snapshot by default', () => {
      const p = state.join('')!
      expect(state.view(p)).toEqual(state.snapshot())
      const s = state.snapshot()
      expect(state.viewOf(p, s)).toBe(s)
    })

    it('should send what viewOf gives', () => {
      const p = state.join('')!
      state.viewOf = (player: Player, s: GameSnapshot) => ({ mine: player.number, ticks: s.ticks })
      expect(state.view(p)).toEqual({ mine: 1, ticks: 0 })
    })
  })
})
