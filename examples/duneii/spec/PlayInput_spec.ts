import { describe, it, expect, vi } from 'vitest'
import { PlayInput } from '../src/PlayInput.ts'
import { Interaction } from '../src/Interaction.ts'
import { Selection } from '../src/Selection.ts'
import type { PlayInputOptions } from '../src/PlayInput.ts'
import type { StructureSnapshot, UnitSnapshot } from '../common/types.ts'
import { must, stub } from './support/stub.ts'

/** A mouse event as the spec gives it: a button, the buttons held and where. */
type Press = { button?: number, buttons?: number, x: number, y: number }
/** A handler the spec calls as the engine would: the engine, and the DOM event. */
type Handler = (target: unknown, detail: Press) => void

describe('PlayInput', () => {
  const state: { units: Record<string, UnitSnapshot>, structures: Record<string, StructureSnapshot> } = {
    units: { 5: stub({ id: 5, house: 1, x: 256 * 3 + 128, y: 256 * 2 + 128, tile: 2 * 64 + 3 }), 6: stub({ id: 6, house: 0, x: 256 * 6, y: 256 * 6 }) },
    structures: { 2: stub({ id: 2, type: 8, house: 1, tiles: [64 + 1, 64 + 2], linked: { type: 4 } }), 3: stub({ id: 3, type: 2, house: 1 }) }
  }
  const make = (overrides: { battle?: object } = {}) => {
    const handlers: Record<string, Handler> = {}
    const game = { addEventListener: (name: string, fn: (event: { target: unknown, detail: Press }) => void) => { handlers[name] = (target, detail) => fn({ target, detail }) }, pointAt: (e: Press) => ({ x: e.x, y: e.y }), mouseX: 0, mouseY: 0 }
    const parts = {
      game,
      layout: { overInset: () => false },
      map: { cellAt: (x: number, y: number) => (x < 0 ? null : { x: Math.floor(x / 16), y: Math.floor(y / 16) }), centreOn: vi.fn() },
      mapView: { toMap: (x: number, y: number) => ({ x, y }) },
      radar: { tileAt: (): { x: number, y: number } | null => null },
      widgets: { rect: () => ({ x: 0, y: 0, width: 0, height: 0 }) },
      buttons: { bind: () => {} },
      battle: Object.assign({
        state,
        house: 1,
        fighting: true,
        units: state.units,
        campaign: { mission: 3, pictures: { briefing: 'B.WSA' } },
        structure: (id: number) => state.structures[id] || null,
        unit: (id: number) => state.units[id] || null,
        missilePalace: () => null
      }, overrides.battle || {}),
      orders: { send: vi.fn() },
      interaction: new Interaction(),
      selection: new Selection(),
      hints: { selected: vi.fn() },
      announcer: { selected: vi.fn() },
      sounds: { unlock: vi.fn() },
      options: { show: vi.fn() },
      mentat: { open: vi.fn() },
      unitSprites: { entity: (id: number) => (stub<Record<number, { x: number, y: number }>>({ 5: { x: 56, y: 40 }, 6: { x: 96, y: 96 } }))[id] || null },
      structures: { 4: { size: [2, 2] }, 8: { size: [2, 2] } }
    }
    return { parts, handlers, input: new PlayInput(stub<PlayInputOptions>(parts)) }
  }

  it('should send the Death Hand target while the palace waits for one', () => {
    const { parts, input } = make({ battle: { missilePalace: () => state.structures[3] } })
    input.mapClick(16 * 10, 16 * 4)
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'missile', structure: 3, tile: 4 * 64 + 10 })
  })

  it('should place the structure on the tile clicked, remembering where for the yard hint', () => {
    const { parts, input } = make()
    parts.interaction.startPlacing(2)
    input.mapClick(16 * 7, 16 * 5)
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'place', structure: 2, tile: 5 * 64 + 7 })
    expect(parts.interaction.placing).toBeNull()
    expect(parts.interaction.placedAt).toEqual({ cell: { x: 7, y: 5 }, size: [2, 2] })
  })

  it('should give the waiting order its target on the map or the radar, for the selected units', () => {
    const { parts, input } = make()
    parts.selection.units = [5]
    parts.interaction.target(0)
    input.mapClick(16 * 9, 16 * 9)
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'action', units: [5], action: 0, tile: 9 * 64 + 9 })
    expect(parts.interaction.targeting).toBeNull()
    parts.radar.tileAt = () => ({ x: 20, y: 30 })
    parts.interaction.target(1)
    input.radarClick(0, 0)
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'action', units: [5], action: 1, tile: 30 * 64 + 20 })
    expect(parts.map.centreOn).not.toHaveBeenCalled()
    input.radarClick(0, 0)
    expect(parts.map.centreOn).toHaveBeenCalledWith(20, 30)
  })

  it('should select what is clicked: a unit announced, the house own structure hinted, empty ground let go', () => {
    const { parts, input } = make()
    input.mapClick(16 * 3, 16 * 2)
    expect(parts.selection.units).toEqual([5])
    expect(parts.announcer.selected).toHaveBeenCalledWith(state.units[5])
    input.mapClick(16 * 1, 16 * 1)
    expect(parts.selection.structure).toEqual(2)
    expect(parts.hints.selected).toHaveBeenCalledWith(state.structures[2])
    input.mapClick(16 * 30, 16 * 30)
    expect(parts.selection.structure).toBeNull()
    expect(parts.selection.units).toEqual([])
    expect(parts.orders.send).not.toHaveBeenCalled()
  })

  it('should box the house own units dragged round, when it is more than a click', () => {
    const { parts, handlers, input } = make()
    handlers.mousedown(parts.game, { button: 0, x: 40, y: 30 })
    expect(parts.sounds.unlock).toHaveBeenCalled()
    expect(parts.interaction.box).toEqual({ x0: 40, y0: 30, x1: 40, y1: 30 })
    handlers.mousemove(parts.game, { buttons: 1, x: 100, y: 100 })
    expect(must(parts.interaction.box, 'box').x1).toEqual(100)
    handlers.mouseup(parts.game, { button: 0, x: 100, y: 100 })
    expect(parts.interaction.box).toBeNull()
    expect(parts.selection.units).toEqual([5])
    // A click (not dragged out) is no box; a press with an order waiting starts none
    handlers.mousedown(parts.game, { button: 0, x: 500, y: 500 })
    handlers.mouseup(parts.game, { button: 0, x: 501, y: 501 })
    expect(parts.selection.units).toEqual([])
    parts.interaction.target(0)
    handlers.mousedown(parts.game, { button: 0, x: 40, y: 30 })
    expect(parts.interaction.box).toBeNull()
    expect(input.onMap(-1, 0)).toBe(false)
  })

  it('should open the Mentat for the house and mission', () => {
    const { parts, input } = make()
    input.openMentat()
    expect(parts.mentat.open).toHaveBeenCalledWith('A', 3, 'B.WSA')
  })
})
