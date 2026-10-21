import { describe, it, expect } from 'vitest'
import { FactoryOffer } from '../src/FactoryOffer.ts'
import type { FactoryOfferOptions } from '../src/FactoryOffer.ts'
import type { StructureSnapshot } from '../common/types.ts'
import { stub } from './support/stub.ts'

describe('FactoryOffer', () => {
  const structure = (fields: Partial<StructureSnapshot>) => stub<StructureSnapshot>(fields)
  const structures = stub<FactoryOfferOptions['structures']>({ 0: { buildCredits: 2, sortPriority: 1, hitpoints: 100 }, 1: { buildCredits: 50, sortPriority: 2 }, 4: { buildCredits: 300, sortPriority: 90 }, 8: { buildCredits: 400, hitpoints: 400 } })
  const units = stub<FactoryOfferOptions['units']>({ 2: { buildCredits: 150, sortPriority: 20 }, 3: { buildCredits: 200, sortPriority: 30 }, 9: { buildCredits: 500, sortPriority: 50 } })
  const make = (credits = 1000) => new FactoryOffer({ structures, units, battle: stub<FactoryOfferOptions['battle']>({ credits }), slots: 2 })

  it('should list what a yard may build, slab and wall first, and what waits on an upgrade', () => {
    const offer = make()
    expect(offer.open(structure({ id: 7, type: 8, options: { mask: 0b10011, waiting: 0 }, objectType: 4 }))).toBe(true)
    expect(offer.items.map((i) => [i.type, i.available, i.cost])).toEqual([[0, 1, 2], [1, 1, 50], [4, 1, 300]])
    expect(offer.selected).toEqual(2)
    expect(offer.base).toEqual(1)
    expect(offer.choice()).toEqual({ order: 'choose', structure: 7, item: 4 })
    offer.open(structure({ id: 7, type: 8, options: { mask: 0b1, waiting: 0b10000 }, objectType: 0 }))
    expect(offer.items.map((i) => [i.type, i.available])).toEqual([[0, 1], [4, -1]])
    expect(offer.choice()).toEqual({ order: 'choose', structure: 7, item: 0 })
    // The one waiting on an upgrade cannot be chosen
    offer.select(1)
    expect(offer.choice()).toBeNull()
    expect(offer.open(structure({ id: 7, type: 8, options: { mask: 0, waiting: 0 } }))).toBe(false)
  })

  it('should scroll the strip to the item chosen', () => {
    const offer = make()
    offer.open(structure({ id: 1, type: 5, options: { mask: 0b1000001100, waiting: 0 }, objectType: 2 }))
    expect(offer.items.map((i) => i.type)).toEqual([9, 3, 2])
    expect(offer.selected).toEqual(2)
    offer.select(0)
    expect(offer.base).toEqual(0)
    offer.select(2)
    expect(offer.base).toEqual(1)
    offer.select(5)
    expect(offer.selected).toEqual(2)
  })

  it('should pick starport units while there is stock and credits, and make the order', () => {
    const offer = make(400)
    offer.open(structure({ id: 3, type: 11, options: { mask: 0b1100, waiting: 0, stock: stub<number[]>({ 2: 2, 3: 0 }), prices: stub<number[]>({ 2: 160, 3: 250 }) }, objectType: -1 }))
    expect(offer.starport).toBe(true)
    expect(offer.items.map((i) => [i.type, i.available, i.cost])).toEqual([[3, 0, 250], [2, 2, 160]])
    offer.select(1)
    offer.more(1)
    offer.more(1)
    expect(offer.item?.amount).toEqual(2)
    expect(offer.spent).toEqual(320)
    offer.more(1)
    expect(offer.item?.amount).toEqual(2)
    offer.more(-1)
    expect(offer.spent).toEqual(160)
    expect(offer.purchase()).toEqual({ order: 'purchase', structure: 3, items: [{ item: 2, amount: 1 }] })
    offer.more(-1)
    offer.more(-1)
    expect(offer.purchase()).toBeNull()
    offer.select(0)
    offer.more(1)
    expect(offer.item?.amount).toEqual(0)
  })

  it('should know the upgrade cost shown for an item waiting on one', () => {
    const offer = make()
    offer.open(structure({ id: 7, type: 8, options: { mask: 1, waiting: 0 }, upgradeTimeLeft: 10, hp: 400 }))
    expect(offer.upgradeCost()).toEqual(200)
    offer.open(structure({ id: 7, type: 8, options: { mask: 1, waiting: 0 }, upgradeTimeLeft: 10, hp: 300 }))
    expect(offer.upgradeCost()).toEqual(0)
    offer.close()
    expect(offer.structure).toBeNull()
  })
})
