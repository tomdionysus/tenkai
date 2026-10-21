import { describe, it, expect, vi } from 'vitest'
import { BattleEvents } from '../src/BattleEvents.ts'
import { Interaction } from '../src/Interaction.ts'
import { Selection } from '../src/Selection.ts'
import type { Mock } from 'vitest'
import type { BattleEventsOptions } from '../src/BattleEvents.ts'
import type { DuneEvent, Position } from '../common/types.ts'
import { must, stub } from './support/stub.ts'

describe('BattleEvents', () => {
  const spy = <K extends string>(...names: K[]) => Object.fromEntries(names.map((n) => [n, vi.fn()])) as Record<K, Mock>
  // An event as the server sends it, or one it does not
  const event = (e: { name: string, data: object }) => stub<DuneEvent>(e)
  const make = (battle: object = {}) => {
    const parts = {
      top: spy('say'),
      hint: spy('show'),
      hints: spy('selected'),
      sounds: spy('play'),
      radar: spy('switched'),
      unitSprites: spy('blink'),
      explosions: spy('start'),
      deaths: spy('died'),
      announcer: spy('destroyed'),
      orders: spy('send'),
      selection: new Selection(),
      interaction: new Interaction(),
      battle: Object.assign({ seen: () => true, structure: () => null }, battle),
      strings: { 82: 'won', 83: 'lost' },
      messages: { 3: 'a hint' }
    }
    const events = new BattleEvents(stub<BattleEventsOptions>(parts))
    return { parts, events: { event: (e: { name: string, data: object }) => events.event(event(e)) } }
  }

  it('should send each event to its part', () => {
    const { parts, events } = make()
    events.event({ name: 'message', data: { text: 'hello', importance: 1 } })
    events.event({ name: 'hint', data: { message: 3, sprite: 9 } })
    events.event({ name: 'ready', data: {} })
    events.event({ name: 'voice', data: { voice: 5 } })
    events.event({ name: 'radar', data: { on: true } })
    events.event({ name: 'blink', data: { unit: 4 } })
    events.event({ name: 'explosion', data: { type: 2, x: 10, y: 20 } })
    events.event({ name: 'destroyed', data: { unit: 4, type: 1, house: 0 } })
    events.event({ name: 'destroyed', data: { tile: 5 } })
    events.event({ name: 'nothing', data: {} })
    expect(parts.top.say).toHaveBeenCalledWith('hello', 1)
    expect(parts.hint.show).toHaveBeenCalledWith('a hint', 9)
    expect(parts.sounds.play.mock.calls).toEqual([[BattleEvents.COMPLETE], [5]])
    expect(parts.radar.switched).toHaveBeenCalledWith(true)
    expect(parts.unitSprites.blink).toHaveBeenCalledWith(4)
    expect(parts.explosions.start).toHaveBeenCalledWith(2, 10, 20)
    expect(parts.deaths.died).toHaveBeenCalledTimes(1)
    expect(parts.announcer.destroyed).toHaveBeenCalledWith({ unit: 4, type: 1, house: 0 })
  })

  it('should hear a shot only where the player has seen', () => {
    const { parts, events } = make({ seen: (p: Position) => p.x > 0 })
    events.event({ name: 'shot', data: { sound: 7, from: { x: 0, y: 0 } } })
    events.event({ name: 'shot', data: { sound: 7, from: { x: 300, y: 0 } } })
    expect(parts.sounds.play.mock.calls).toEqual([[7]])
  })

  it('should end the mission in a box with no picture, proceeding when it is clicked away', () => {
    const { parts, events } = make()
    events.event({ name: 'won', data: {} })
    expect(parts.hint.show).toHaveBeenCalledWith('won', -1, expect.any(Function))
    must(parts.hint.show.mock.lastCall, 'a call')[2]()
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'proceed' })
  })

  it('should select the yard again when a structure is placed, its panel held while its hint shows', () => {
    const yard = { id: 2, type: 8 }
    const { parts, events } = make({ structure: (id: number) => (id === 2 ? yard : null) })
    parts.selection.units = [5]
    parts.hints.selected.mockReturnValue(true)
    events.event({ name: 'placed', data: { yard: 2, type: 4 } })
    expect(parts.selection.structure).toEqual(2)
    expect(parts.selection.units).toEqual([])
    expect(parts.interaction.held).toEqual(4)
    must(parts.hints.selected.mock.lastCall, 'a call')[1]()
    expect(parts.interaction.held).toBeNull()
    // No hint to show: the panel is not held
    parts.hints.selected.mockReturnValue(false)
    events.event({ name: 'placed', data: { yard: 2, type: 4 } })
    expect(parts.interaction.held).toBeNull()
    events.event({ name: 'placed', data: { yard: 9, type: 4 } })
    expect(parts.hints.selected).toHaveBeenCalledTimes(2)
  })
})
