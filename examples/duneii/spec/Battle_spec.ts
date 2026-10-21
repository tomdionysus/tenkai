import { describe, it, expect } from 'vitest'
import { Battle } from '../src/Battle.ts'
import { GameClient } from '../../../index.ts'
import type { DunePlayer, DuneState, Order } from '../common/types.ts'
import { stub } from './support/stub.ts'

describe('Battle', () => {
  const state = stub<DuneState>({
    players: [{ number: 1, house: 1 }, { number: 2, house: 0 }],
    houses: { 0: { credits: 50 }, 1: { credits: 1200, hintsShown: [5] } },
    landscape: { seen: { 1: ['0110', '1000'] } },
    units: { 7: { id: 7, house: 1, x: 2 * 256 + 128, y: 1 * 256 }, 8: { id: 8, house: 0, x: 256, y: 256, inside: true } },
    structures: { 3: { id: 3, type: 2, house: 1, missileUntil: 900 }, 4: { id: 4, type: 2, house: 0, missileUntil: 900 } },
    saves: [{ slot: 0, name: 'one' }],
    campaign: { phase: 'battle' }
  })
  // A client as it is after the welcome: the state and the player it was sent
  const joined = (s = state, player: Partial<DunePlayer> = { number: 1 }) => {
    const client = new GameClient<DuneState, Order>({ tickTime: 1 / 20 })
    client.state = s
    client.player = stub<DunePlayer>(player)
    return new Battle({ client })
  }

  it('should answer nothing before joining', () => {
    const b = new Battle({ client: new GameClient<DuneState, Order>() })
    expect(b.state).toBeNull()
    expect(b.house).toBeNull()
    expect(b.fighting).toBe(false)
    expect(b.credits).toEqual(0)
    expect(b.people).toEqual(1)
    expect(b.saves).toEqual([])
    expect(b.unit(7)).toBeNull()
    expect(b.seen({ x: 0, y: 0 })).toBe(false)
    expect(b.missilePalace()).toBeNull()
    expect(b.fraction()).toEqual(1)
  })

  it('should know the player house, the battle, the credits, the people and the saves', () => {
    const b = joined()
    expect(b.house).toEqual(1)
    expect(b.fighting).toBe(true)
    expect(b.mine?.credits).toEqual(1200)
    expect(b.credits).toEqual(1200)
    expect(b.people).toEqual(2)
    expect(b.saves.length).toEqual(1)
    expect(b.campaign?.phase).toEqual('battle')
    expect(joined(state, { number: 3 }).house).toBeNull()
    // The welcome's view from the tick before the join: the welcome's own house until the state lists the player
    expect(joined(state, { number: 3, house: 2 }).house).toEqual(2)
    expect(joined(Object.assign({}, state, { players: [{ number: 3, house: 0 }] }), { number: 3, house: 2 }).house).toEqual(0)
  })

  it('should find units and structures, by id and by tile', () => {
    const b = joined()
    expect(b.unit(7)?.house).toEqual(1)
    expect(b.structure(4)?.house).toEqual(0)
    expect(b.unitOn(66)?.id).toEqual(7)
    expect(b.unitOn(65)).toBeNull()
    expect(Battle.tileOf({ x: 256 * 3, y: 256 * 2 })).toEqual(2 * 64 + 3)
  })

  it('should know what the house has seen, its palace waiting for a target and its hints shown', () => {
    const b = joined()
    expect(b.seen({ x: 256, y: 0 })).toBe(true)
    expect(b.seen({ x: 0, y: 0 })).toBe(false)
    expect(b.seen({ x: 0, y: 256 * 5 })).toBe(false)
    expect(b.missilePalace()?.id).toEqual(3)
    expect(b.hintShown(5)).toBe(true)
    expect(b.hintShown(6)).toBe(false)
  })
})
