import { describe, it, expect } from 'vitest'
import { DroidLift } from '../common/DroidLift.ts'
import { DroidStates } from '../common/DroidStates.ts'
import type { Droids } from '../common/Droids.ts'
import type { Car } from '../common/Lifts.ts'
import type { LiftRider } from '../common/types.ts'

/** A droid as the lift reads it: its id, its state and its record. */
interface FakeDroid {
  id: number
  state: number
  record: { slot: number, f: number, state: number, body: { x: number, y: number, z: number }, mover: { force (): void, ghost: boolean } } | null
}

const { MOVING, RIDING } = DroidStates

describe('DroidLift', () => {
  // Droids with a record, a car 0 and its riders, as the lift needs them
  const setUp = (droidList: FakeDroid[]) => {
    // (stand-ins for car 0 and its rider places: only what the lift reads)
    const car = { x: 803, y: 771, z: 0, end: 'A', moving: false, passenger: null as number | null }
    const rider = { offset: [0, 0, 3], arrive: [2, 131], ride: [2, 128] } as unknown as LiftRider
    const droids = {
      list: droidList,
      droid: (id: number) => droidList.find((d) => d.id === id),
      setState: (d: FakeDroid, s: number) => { d.state = s; if (d.record) d.record.state = s },
      game: { lifts: () => ({ cars: [car], riders: [rider, rider] }) }
    }
    // (a stand-in for the droids: only what the lift asks of them)
    return { lift: new DroidLift(droids as unknown as Droids), car: car as unknown as Car, rider }
  }
  const onScreen = (id: number, slot: number, state: number = RIDING): FakeDroid => ({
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
