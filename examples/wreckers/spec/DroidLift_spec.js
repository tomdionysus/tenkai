import { describe, it, expect } from 'vitest'
import { DroidLift } from '../common/DroidLift.js'
import { DroidStates } from '../common/DroidStates.js'

const { MOVING, RIDING } = DroidStates

describe('DroidLift', () => {
  // Droids with a record, a car 0 and its riders, as the lift needs them
  const setUp = (droidList) => {
    const car = { x: 803, y: 771, z: 0, end: 'A', moving: false, passenger: null }
    const rider = { offset: [0, 0, 3], arrive: [2, 131], ride: [2, 128] }
    const droids = {
      list: droidList,
      droid: (id) => droidList.find((d) => d.id === id),
      setState: (d, s) => { d.state = s; if (d.record) d.record.state = s },
      game: { lifts: () => ({ cars: [car], riders: [rider, rider] }) }
    }
    return { lift: new DroidLift(droids), car, rider }
  }
  const onScreen = (id, slot, state = RIDING) => ({
    id,
    state,
    record: { slot, f: 0, state, body: { x: 0, y: 0, z: 0 }, mover: { force () {}, ghost: false } }
  })

  it('should put off a droid in any record, the high ones too (the original left those aboard)', () => {
    const d = onScreen(1, 8)
    const { lift, car, rider } = setUp([d])
    lift.queue[0] = 1
    lift.offLift(1, car, rider, 0)
    expect(d.state).toBe(MOVING)
    expect(lift.queue[0]).toBe(0xff)
  })

  it('should put off a droid left riding while the car is at rest and not carrying it', () => {
    const stranded = onScreen(1, 3)
    const { lift, car } = setUp([stranded])
    lift.queue[0] = 1
    car.moving = true
    car.passenger = 1
    lift.putOffStranded()
    expect(stranded.state).toBe(RIDING)
    car.moving = false
    car.passenger = null
    lift.putOffStranded()
    expect(stranded.state).toBe(MOVING)
    expect(lift.queue[0]).toBe(0xff)
  })
})
