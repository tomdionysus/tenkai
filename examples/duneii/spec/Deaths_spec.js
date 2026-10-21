import { Deaths } from '../remake/client/Deaths.js'

describe('Deaths', () => {
  const make = (seen = true) => {
    const explosions = { start: jasmine.createSpy('start') }
    const sounds = { play: jasmine.createSpy('play') }
    const deaths = new Deaths({
      explosions,
      sounds,
      battle: { seen: () => seen },
      units: { 1: { movementType: 0 }, 2: { movementType: 2 }, 3: { movementType: 4 } },
      structures: { 4: { size: [2, 1] } }
    })
    return { explosions, sounds, deaths }
  }

  it('should explode a vehicle by its movement type, and cry for a soldier seen', () => {
    const { explosions, sounds, deaths } = make()
    deaths.died({ unit: 1, type: 2, x: 100, y: 200 })
    expect(explosions.start).toHaveBeenCalledWith(6, 100, 200)
    deaths.died({ unit: 2, type: 3, x: 1, y: 2 })
    expect(explosions.start).toHaveBeenCalledWith(16, 1, 2)
    deaths.died({ unit: 3, type: 1, x: 1, y: 2 })
    expect(sounds.play).toHaveBeenCalledWith(Deaths.DEATH_CRY)
    expect(explosions.start).toHaveBeenCalledTimes(2)
    deaths.died({ unit: 4, type: 99, x: 1, y: 2 })
    expect(explosions.start).toHaveBeenCalledTimes(2)
  })

  it('should not cry for a soldier unseen', () => {
    const { sounds, deaths } = make(false)
    deaths.died({ unit: 3, type: 1, x: 1, y: 2 })
    expect(sounds.play).not.toHaveBeenCalled()
  })

  it('should explode a structure over each of its tiles', () => {
    const { explosions, deaths } = make()
    deaths.died({ type: 4, tile: 64 + 3 })
    expect(explosions.start.calls.allArgs()).toEqual([[14, 3 * 256 + 128, 1 * 256 + 128], [14, 4 * 256 + 128, 1 * 256 + 128]])
    deaths.died({ type: 9, tile: 0 })
    expect(explosions.start).toHaveBeenCalledTimes(2)
  })
})
