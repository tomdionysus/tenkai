import { describe, it, expect, vi } from 'vitest'
import { HintPolicy } from '../src/HintPolicy.ts'
import type { HintPolicyOptions } from '../src/HintPolicy.ts'
import type { StructureSnapshot } from '../common/types.ts'
import { stub } from './support/stub.ts'

describe('HintPolicy', () => {
  const structure = (fields: Partial<StructureSnapshot>) => stub<StructureSnapshot>(fields)
  const make = (shown: number[] = []) => {
    const hint = { show: vi.fn() }
    const orders = { send: vi.fn() }
    const hints = new HintPolicy({
      hint: stub<HintPolicyOptions['hint']>(hint),
      orders: stub<HintPolicyOptions['orders']>(orders),
      battle: stub<HintPolicyOptions['battle']>({ hintShown: (m: number) => shown.includes(m) }),
      structures: stub<HintPolicyOptions['structures']>({ 8: { hintStringId: 20, spriteId: 73 }, 9: { hintStringId: 0 }, 10: { hintStringId: 70 } }),
      messages: stub<string[]>({ 20: 'All structures are built here.' })
    })
    return { hint, orders, hints }
  }

  it('should show a structure hint once a game and tell the server', () => {
    const { hint, orders, hints } = make()
    const closed = () => {}
    expect(hints.selected(structure({ type: 8 }), closed)).toBe(true)
    expect(hint.show).toHaveBeenCalledWith('All structures are built here.', 73, closed)
    expect(orders.send).toHaveBeenCalledWith({ order: 'hinted', message: 20 })
    expect(hints.selected(structure({ type: 8 }))).toBe(false)
    hints.clear()
    expect(hints.selected(structure({ type: 8 }))).toBe(true)
  })

  it('should show nothing for a structure without a hint, a server hint, or one the server has as shown', () => {
    const { hint, hints } = make([20])
    expect(hints.selected(structure({ type: 8 }))).toBe(false)
    expect(hints.selected(structure({ type: 9 }))).toBe(false)
    expect(hints.selected(structure({ type: 10 }))).toBe(false)
    expect(hints.selected(structure({ type: 11 }))).toBe(false)
    expect(hint.show).not.toHaveBeenCalled()
  })
})
