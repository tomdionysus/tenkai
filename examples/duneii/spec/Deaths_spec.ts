import { describe, it, expect, vi } from 'vitest'
import { Deaths } from '../src/Deaths.ts'
import type { DeathsOptions } from '../src/Deaths.ts'
import type { StructureDestroyed, UnitDestroyed } from '../common/types.ts'
import { stub } from './support/stub.ts'

describe('Deaths', () => {
  const unit = (fields: Partial<UnitDestroyed>) => stub<UnitDestroyed>(fields)
  const structure = (fields: Partial<StructureDestroyed>) => stub<StructureDestroyed>(fields)
  const make = (seen = true) => {
    const explosions = { start: vi.fn() }
    const sounds = { play: vi.fn() }
    const deaths = new Deaths({
      explosions: stub<DeathsOptions['explosions']>(explosions),
      sounds: stub<DeathsOptions['sounds']>(sounds),
      battle: stub<DeathsOptions['battle']>({ seen: () => seen }),
      units: stub<DeathsOptions['units']>({ 1: { movementType: 0 }, 2: { movementType: 2 }, 3: { movementType: 4 } }),
      structures: stub<DeathsOptions['structures']>({ 4: { size: [2, 1] } })
    })
    return { explosions, sounds, deaths }
  }

  it('should explode a vehicle by its movement type, and cry for a soldier seen', () => {
    const { explosions, sounds, deaths } = make()
    deaths.died(unit({ unit: 1, type: 2, x: 100, y: 200 }))
    expect(explosions.start).toHaveBeenCalledWith(6, 100, 200)
    deaths.died(unit({ unit: 2, type: 3, x: 1, y: 2 }))
    expect(explosions.start).toHaveBeenCalledWith(16, 1, 2)
    deaths.died(unit({ unit: 3, type: 1, x: 1, y: 2 }))
    expect(sounds.play).toHaveBeenCalledWith(Deaths.DEATH_CRY)
    expect(explosions.start).toHaveBeenCalledTimes(2)
    deaths.died(unit({ unit: 4, type: 99, x: 1, y: 2 }))
    expect(explosions.start).toHaveBeenCalledTimes(2)
  })

  it('should not cry for a soldier unseen', () => {
    const { sounds, deaths } = make(false)
    deaths.died(unit({ unit: 3, type: 1, x: 1, y: 2 }))
    expect(sounds.play).not.toHaveBeenCalled()
  })

  it('should explode a structure over each of its tiles', () => {
    const { explosions, deaths } = make()
    deaths.died(structure({ type: 4, tile: 64 + 3 }))
    expect(explosions.start.mock.calls).toEqual([[14, 3 * 256 + 128, 1 * 256 + 128], [14, 4 * 256 + 128, 1 * 256 + 128]])
    deaths.died(structure({ type: 9, tile: 0 }))
    expect(explosions.start).toHaveBeenCalledTimes(2)
  })
})
