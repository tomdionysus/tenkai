import { describe, it, expect, vi } from 'vitest'
import { Announcer } from '../src/Announcer.js'

describe('Announcer', () => {
  const make = () => {
    const top = { say: vi.fn() }
    const announcer = new Announcer({
      top,
      battle: { houseOf: (n) => ({ 1: { name: 'Atreides' } })[n] || null },
      units: { 3: { stringIdAbbrev: 200, name: 'Trike' }, 16: { stringIdAbbrev: 201, name: 'Harvester' } },
      strings: { 200: 'Trike', 201: 'Harvester', 121: ' is %d percent full', 122: ' is %d percent full and harvesting', 123: ' is %d percent full and heading back', 125: ' is empty', 61: 'Atreides unit destroyed.' }
    })
    return { top, announcer }
  }

  it('should say a unit house and name', () => {
    const { top, announcer } = make()
    announcer.selected({ house: 1, type: 3 })
    expect(top.say).toHaveBeenCalledWith('Atreides Trike.', 2)
    announcer.selected({ house: 7, type: 3 })
    expect(top.say).toHaveBeenCalledTimes(1)
  })

  it('should say a harvester load as the original words it', () => {
    const { top, announcer } = make()
    announcer.selected({ house: 1, type: 16, spice: 34, harvesting: true })
    expect(top.say).toHaveBeenCalledWith('Atreides Harvester is 34 percent full and harvesting.', 2)
    announcer.selected({ house: 1, type: 16, spice: 100, action: Announcer.RETURN })
    expect(top.say).toHaveBeenCalledWith('Atreides Harvester is 100 percent full and heading back.', 2)
    announcer.selected({ house: 1, type: 16, spice: 0 })
    expect(top.say).toHaveBeenCalledWith('Atreides Harvester is empty.', 2)
  })

  it('should say a unit destroyed in its own house words', () => {
    const { top, announcer } = make()
    announcer.destroyed({ house: 1 })
    expect(top.say).toHaveBeenCalledWith('Atreides unit destroyed.')
    announcer.destroyed({})
    announcer.destroyed({ house: 5 })
    expect(top.say).toHaveBeenCalledTimes(1)
  })
})
