import { describe, it, expect, vi } from 'vitest'
import { PanelButtons } from '../src/PanelButtons.ts'
import { Interaction } from '../src/Interaction.ts'
import { Selection } from '../src/Selection.ts'
import type { PanelButtonsOptions } from '../src/PanelButtons.ts'
import type { StructureSnapshot, UnitSnapshot } from '../common/types.ts'
import { stub } from './support/stub.ts'

describe('PanelButtons', () => {
  const st = (fields: Partial<StructureSnapshot>) => stub<StructureSnapshot>(fields)
  const un = (fields: Partial<UnitSnapshot>) => stub<UnitSnapshot>(fields)
  const units = stub<PanelButtonsOptions['units']>({ 1: { actionsPlayer: [0, 1, 2, 3], stringIdAbbrev: 300, buildTime: 64 }, 2: { actionsPlayer: [0, 1, 4], stringIdAbbrev: 301 } })
  const structures = stub<PanelButtonsOptions['structures']>({ 8: { hitpoints: 400, stringIdAbbrev: 302 }, 4: { hitpoints: 200, buildTime: 80 } })
  const actions = stub<PanelButtonsOptions['actions']>({ 0: { selectionType: 1 }, 1: { selectionType: 1 }, 2: { selectionType: 0 }, 3: { selectionType: 0 }, 4: { selectionType: 1 } })
  const strings = stub<string[]>({ 1: 'Attack', 2: 'Move', 3: 'Retreat', 4: 'Guard', 5: 'Harvest', 300: 'Trike', 302: 'Const. Yard' })
  const make = (state: { units: Record<string, UnitSnapshot>, structures: Record<string, StructureSnapshot> }) => {
    const battle = { state, house: 1, unit: (id: number) => state.units[id] || null, structure: (id: number) => state.structures[id] || null }
    const parts = {
      widgets: { rect: () => ({ x: 0, y: 0, width: 10, height: 10 }) },
      selection: new Selection(),
      orders: { send: vi.fn() },
      interaction: new Interaction(),
      battle,
      factory: { show: vi.fn() },
      units,
      structures,
      actions,
      strings
    }
    return { parts, buttons: new PanelButtons(stub<PanelButtonsOptions>(parts)) }
  }
  const state = {
    units: { 5: un({ id: 5, house: 1, type: 1, tile: 70 }), 6: un({ id: 6, house: 1, type: 2, tile: 71 }), 7: un({ id: 7, house: 0, type: 1, tile: 72 }) },
    structures: {
      2: st({ id: 2, type: 8, house: 1, hp: 400, options: stub({ mask: 1 }), linked: null, objectType: 4, countDown: 0 }),
      3: st({ id: 3, type: 8, house: 1, hp: 100, options: stub({ mask: 1 }), linked: stub({ type: 4 }), countDown: 256 * 20, objectType: 4 }),
      9: st({ id: 9, type: 8, house: 0, hp: 100 })
    }
  }

  it('should offer only the orders every selected unit can be given, and none for another house unit', () => {
    const { parts, buttons } = make(state)
    parts.selection.units = [5]
    expect(buttons.orderOptions()).toEqual([0, 1, 2, 3])
    parts.selection.units = [5, 6]
    expect(buttons.orderOptions()).toEqual([0, 1])
    parts.selection.units = [7]
    expect(buttons.orderOptions()).toEqual([])
    expect(buttons.unitSelected()).toBe(true)
    parts.selection.units = [99]
    expect(buttons.unitSelected()).toBe(false)
  })

  it('should send an order at once, or wait for its target (Retreat too)', () => {
    const { parts, buttons } = make(state)
    parts.selection.units = [5]
    buttons.orderButton(3)
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'action', units: [5], action: 3, tile: 70 })
    buttons.orderButton(0)
    expect(parts.interaction.targeting).toEqual(0)
    buttons.orderButton(2)
    expect(parts.interaction.targeting).toEqual(2)
    buttons.orderButton(9)
    expect(parts.orders.send).toHaveBeenCalledTimes(1)
  })

  it('should press a button by its name first letter, and R for Repair', () => {
    const { parts, buttons } = make(state)
    parts.selection.units = [5]
    expect(buttons.shortcut('g')).toBe(true)
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'action', units: [5], action: 3, tile: 70 })
    expect(buttons.shortcut('x')).toBe(false)
    parts.selection.units = []
    parts.selection.structure = 3
    expect(buttons.repairButton()).toEqual(PanelButtons.REPAIR)
    expect(buttons.shortcut('R')).toBe(true)
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'repair', structure: 3 })
    parts.selection.structure = 2
    expect(buttons.repairButton()).toBeNull()
    expect(buttons.shortcut('r')).toBe(false)
    parts.selection.structure = 9
    expect(buttons.repairButton()).toBeNull()
  })

  it('should word production as the original and act on the button', () => {
    const { parts, buttons } = make(state)
    const s2 = state.structures[2]
    const s3 = state.structures[3]
    expect(buttons.status(s2)).toEqual(PanelButtons.BUILD_IT)
    expect(buttons.status(s3)).toEqual(PanelButtons.DONE)
    expect(buttons.percent(s3)).toEqual(75)
    expect(buttons.status(Object.assign({}, s3, { onHold: true }))).toEqual(PanelButtons.ON_HOLD)
    expect(buttons.status(Object.assign({}, s3, { countDown: 0 }))).toEqual(PanelButtons.PLACE_IT)
    expect(buttons.status(Object.assign({}, s3, { countDown: 0, type: 5 }))).toEqual(PanelButtons.COMPLETED)
    expect(buttons.status(Object.assign({}, s3, { upgrading: true }))).toEqual(PanelButtons.UPGRADING_DONE)
    parts.selection.structure = 2
    expect(buttons.structureSelected()).toBe(true)
    buttons.act()
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'build', structure: 2 })
    parts.selection.structure = 3
    buttons.act()
    expect(parts.orders.send).toHaveBeenCalledWith({ order: 'hold', structure: 3 })
    s3.countDown = 0
    buttons.act()
    expect(parts.interaction.placing).toEqual(3)
    s3.countDown = 256 * 20
    expect(buttons.nameOf(structures[8])).toEqual('Const. Yard')
    expect(buttons.infoOf(s2, 4)).toBe(structures[4])
  })

  it('should know when the palace weapon is ready', () => {
    const palace = st({ id: 4, type: 2, house: 1, countDown: 0 })
    const { parts, buttons } = make({ units: {}, structures: { 4: palace } })
    parts.selection.structure = 4
    expect(buttons.palaceReady()).toBe(true)
    palace.missileUntil = 50
    expect(buttons.palaceReady()).toBe(false)
  })
})
