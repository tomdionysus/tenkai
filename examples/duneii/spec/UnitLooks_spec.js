import { describe, it, expect } from 'vitest'
import { UnitLooks } from '../src/UnitLooks.js'
import { UnitFacings } from '../src/UnitFacings.js'
import { VehicleLook } from '../src/VehicleLook.js'
import { Entity } from '../../../index.ts'

describe('UnitLooks', () => {
  const looks = new UnitLooks({ facings: new UnitFacings(), worm: [0, 26] })

  it('should choose a look by movement type and display mode', () => {
    expect(looks.for({ movementType: 5, displayMode: 0 })).toBe(looks.worm)
    expect(looks.for({ movementType: 4, displayMode: 1 })).toBe(looks.air)
    expect(looks.for({ movementType: 4, displayMode: 5 })).toBe(looks.air)
    expect(looks.for({ movementType: 4, displayMode: 2 })).toBe(looks.rocket)
    expect(looks.for({ movementType: 1, displayMode: 0 })).toBe(looks.single)
    expect(looks.for({ movementType: 0, displayMode: 3 })).toBe(looks.infantry)
    expect(looks.for({ movementType: 0, displayMode: 4 })).toBe(looks.infantry)
    expect(looks.for({ movementType: 2, displayMode: 1 })).toBe(looks.vehicle)
  })

  it('should draw a vehicle with its turret, mirrored for the west side, and its smoke when hurt', () => {
    const got = []
    const sprites = { get: (n, o) => { got.push([n, o]); return { n } } }
    const child = () => Object.assign(new Entity({ tile: null }), {})
    const e = { sprites, turret: child(), smoke: child(), spray: child(), picture: (x, sheet) => { x.visible = !!sheet; x.sheet = sheet } }
    const vehicle = new VehicleLook({ facings: new UnitFacings() })
    // Facing west (192 of 256): the east picture mirrored
    vehicle.show(e, { facing: 192, turret: 192, smoking: true }, { groundSpriteId: 100, turretSpriteId: 110 }, [1, 2], 0, 3)
    expect(got[0]).toEqual([102, { map: [1, 2], flip: true }])
    expect(got[1]).toEqual([112, { map: [1, 2], flip: true }])
    expect(e.turret.visible).toBe(true)
    expect(got[2][0]).toEqual(181)
    expect(e.smoke.y).toEqual(-14)
    expect(e.spray.visible).toBe(false)
    vehicle.show(e, { facing: 0 }, { groundSpriteId: 100, turretSpriteId: -1 }, [1, 2], 0, 0)
    expect(e.turret.visible).toBe(false)
    expect(e.smoke.visible).toBe(false)
  })
})
