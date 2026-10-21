// The droids' elevator queue (notes/droidlift.md): a droid bound for the other deck queues for car 0, in the
// lobby corridor, and the head of the queue boards it. Its own state is the queue (the head, then 11 tail places;
// $FF free); the droids themselves (common/Droids.ts) are its collaborator, for finding a droid, setting its state,
// walking it and restarting its script.

import { DroidStates } from './DroidStates.ts'
import { Snapshot } from './Snapshot.ts'
import type { Droid, DroidLifts, Droids, OnScreenDroid } from './Droids.ts'
import type { Car } from './Lifts.ts'
import type { LiftRider } from './types.ts'

const { MOVING, RIDING, QUEUE, FREE } = DroidStates
// Zone 34, the elevator: a queued droid's waypoint is 34 + its place in the queue
const ELEVATOR = 34
// The arrival command's step for a droid put off off screen, by direction 1-4 (+X, +Y, -X, -Y)
const PUT_OFF: Record<number, [number, number]> = { 1: [16, 0], 2: [0, 28], 3: [-16, 0], 0: [0, -8] }

/** The queue as plain data. */
export interface DroidLiftSnapshot {
  queue: number[]
}

/** What stops a queued droid acting: the lifts, car 0, and whether the officer keeps it busy. */
export interface QueueCar {
  lifts: DroidLifts
  car: Car
  busy: boolean
}

export class DroidLift {
  declare droids: Droids
  /** The head, then 11 tail places: droid ids, $FF free. */
  declare queue: number[]

  /** @param droids */
  constructor (droids: Droids) {
    this.droids = droids
    this.queue = new Array(12).fill(0xff)
  }

  /** Whether no droid heads the queue or waits second (the lifts' test before car 0 goes on its own). */
  get empty (): boolean {
    return this.queue[0] === 0xff && this.queue[1] === 0xff
  }

  // Join at the tail (the first free byte after the head; the original does not check for a full queue): the
  // waypoint is 34 + the place
  join (d: Droid): number {
    let place = 1
    while (place < 11 && this.queue[place] !== 0xff) place++
    this.queue[place] = d.id
    return ELEVATOR + place
  }

  // Its place in the queue, searching the first `n` bytes, or -1
  place (id: number, n: number): number {
    for (let i = 0; i < n; i++) if (this.queue[i] === id) return i
    return -1
  }

  // The second becomes the head, everyone moving up a byte (bytes 1-10 copied onto 0-9)
  moveUp (): void {
    for (let i = 0; i < 10; i++) this.queue[i] = this.queue[i + 1]
  }

  /**
   * The elevator update's first half, every tick before the cars: the head is kept only while riding or queued;
   * the tail keeps, in order, those queued or walking to a queue point, and drops the rest (given another order,
   * shot, floating, out of control...)
   */
  upkeep (): void {
    const droids = this.droids
    this.putOffStranded()
    const head = this.queue[0]
    if (head !== 0xff) {
      const d = droids.droid(head)
      if (!d || (d.state !== RIDING && d.state !== QUEUE)) this.queue[0] = 0xff
    }
    const kept: number[] = []
    for (let i = 1; i < 12; i++) {
      const id = this.queue[i]
      if (id === 0xff) continue
      const d = droids.droid(id)
      if (!d || d.state === FREE) continue
      if (d.record) d.f = d.record.f
      if (d.state === QUEUE || (d.state === MOVING && d.f > 33 && d.f < 0x80)) kept.push(id)
    }
    for (let i = 1; i < 12; i++) this.queue[i] = i - 1 < kept.length ? kept[i - 1] : 0xff
  }

  // The remake's safety net: a droid riding while car 0 is at rest and not carrying it (however it came to be left
  // aboard) is put off where the car stands, so the queue can never be blocked by it
  putOffStranded (): void {
    const game = this.droids.game
    const lifts = game.lifts && game.lifts()
    if (!lifts) return
    const car = lifts.cars[0]
    if (car.moving) return
    for (const d of this.droids.list) {
      if (d.state === RIDING && car.passenger !== d.id) this.offLift(d.id, car, lifts.riders[car.end === 'B' ? 1 : 0], car.z)
    }
  }

  // What stops a queued droid acting: car 0 moving, the officer in the elevator's doorway, having
  // called it or boarding any lift (state $10)
  carFor (d: Droid): QueueCar | null {
    const game = this.droids.game
    const lifts = game.lifts && game.lifts()
    if (!lifts) return null
    return { lifts, car: lifts.cars[0], busy: lifts.inElevatorDoor || lifts.called || !!lifts.boarding }
  }

  // State 6 on screen: only the head, or the second with no head, acts. With car 0 at rest at this
  // deck the second moves up and the head heads for the shaft point; at the other deck, it sends the car
  queued (d: OnScreenDroid): void {
    const droids = this.droids
    const r = d.record
    if (this.place(d.id, 10) < 0) {
      droids.setState(d, MOVING)
      r.f = 0xff
      return droids.walk(d)
    }
    const head = this.queue[0]
    if (d.id !== head && d.id !== this.queue[1]) return droids.walk(d)
    const lower = r.body.z < 0x180
    const c = this.carFor(d)
    if (!c || c.car.moving || (d.id !== head && head !== 0xff) || c.busy) return droids.walk(d)
    if (c.car.end === (lower ? 'A' : 'B')) {
      r.f = ELEVATOR
      if (d.id !== head) this.moveUp()
      return droids.walk(d)
    }
    // At the other deck: sent for (passenger $E), moving from the next tick
    c.car.end = lower ? 'A' : 'B'
    c.car.moving = true
    c.car.passenger = 'sent'
    droids.restart(r, 0)
  }

  /**
   * Types 30 and 31, the shaft floor (30 upper, 31 lower), for a droid stepping in: a rider passes; the
   * queue's head boards car 0 when it is at rest at this end (and leaves at once); anyone else in the queue is
   * stopped as by a wall; any other droid is turned back.
   */
  shaftFloor (d: Droid, upper: boolean): boolean {
    const droids = this.droids
    // (a droid stepping onto the shaft floor is on screen: it has its record)
    const r = d.record as NonNullable<Droid['record']>
    if (d.state === RIDING) return true
    if (d.state === QUEUE) {
      if (d.id !== this.queue[0]) {
        r.axis = !r.axis
        return false
      }
      const c = this.carFor(d)
      if (c && !c.car.moving && c.car.end === (upper ? 'B' : 'A')) {
        c.car.end = upper ? 'A' : 'B'
        c.car.moving = true
        c.car.passenger = d.id
        const rider = c.lifts.riders[upper ? 0 : 1]
        r.f = 0
        droids.setState(d, RIDING)
        d.zone = ELEVATOR
        r.delay = 0
        r.mover.ghost = true
        r.mover.force(rider.ride[0], rider.ride[1] & 0x7f)
        return true
      }
      r.delay = 0
      droids.restart(r, 0)
      return false
    }
    droids.restart(r, (((r.mover.command - 1) ^ 2) & 3) + 1)
    r.delay = 10
    return false
  }

  // State 5 on screen: placed on the car each tick by the rider record for its direction, standing
  ride (d: OnScreenDroid): void {
    const game = this.droids.game
    const r = d.record
    const lifts = game.lifts && game.lifts()
    if (!lifts) return
    const car = lifts.cars[0]
    const rider = lifts.riders[car.end === 'B' ? 1 : 0]
    r.mover.ghost = true
    Object.assign(r.body, { x: car.x + rider.offset[0], y: car.y + rider.offset[1], z: car.z + rider.offset[2] })
    d.zone = ELEVATOR
    if (r.mover.frame < 12) r.mover.force(rider.ride[0], rider.ride[1] & 0x7f)
  }

  /**
   * Car 0 has put droid `id` off at its end: off screen, 16 units -X of the shaft (by the arrival
   * command), standing to plan again; on screen (records 1-7 only), walking out -X with collisions off and no AI
   * for 5 ticks. Either way the queue's head is cleared. (The original never finds a droid in records 8-10: it
   * stays riding and the queue is blocked for good. With several players' views streaming droids in, those records
   * are used often, so the remake puts every droid off.)
   */
  offLift (id: number, car: Car, rider: LiftRider, mapZ: number): void {
    const droids = this.droids
    const d = droids.droid(id)
    if (!d) return
    if (!d.record) {
      const [dx, dy] = PUT_OFF[rider.arrive[1] & 3]
      Object.assign(d, { state: MOVING, zone: 0, f: 0xff, x: (car.x & ~3) + dx, y: (car.y & ~3) + dy, z: car.z })
      // The map position is the car's, as computed the tick before
      const p = droids.game.project(car.x, car.y, mapZ)
      d.mapX = p.x
      d.mapY = p.y
      droids.rezone(d, d.x, d.y, d.z)
      this.queue[0] = 0xff
      return
    }
    const r = d.record
    droids.setState(d, MOVING)
    r.f = 0xff
    r.delay = 5
    r.mover.ghost = true
    r.leaving = true
    r.mover.force(rider.arrive[0], rider.arrive[1] & 0x7f)
    Object.assign(r.body, { x: (car.x + rider.offset[0]) & ~3, y: (car.y + rider.offset[1]) & ~3, z: (car.z + rider.offset[2]) & ~15 })
    this.queue[0] = 0xff
  }

  // State 6 off screen: as on screen, but the head boards from where it stands, the queue moving up at
  // once, and the car leaves this tick
  queuedOff (d: Droid): boolean | void {
    const droids = this.droids
    if (this.place(d.id, 10) < 0) {
      d.state = MOVING
      d.f = 0xff
      droids.travel(d)
      return
    }
    const head = this.queue[0]
    if (d.id !== head && d.id !== this.queue[1]) return droids.travel(d)
    const lower = d.z < 0x180
    const c = this.carFor(d)
    if (!c || c.car.moving || (d.id !== head && head !== 0xff)) return droids.travel(d)
    if (c.lifts.inElevatorDoor || c.lifts.called) return droids.travel(d)
    if (c.lifts.boarding) {
      // The officer walking to a lift's boarding point: the original runs the on-screen walker on the entity,
      // whose command lands in the low byte of its Y (Y = $xx83)
      d.y = (d.y & ~0xff) | 0x83
      return
    }
    if (c.car.end === (lower ? 'A' : 'B')) {
      d.f = 0
      d.state = RIDING
      d.zone = ELEVATOR
      this.moveUp()
      c.car.end = lower ? 'B' : 'A'
      c.car.moving = true
      c.car.passenger = d.id
      return
    }
    c.car.end = lower ? 'A' : 'B'
    c.car.moving = true
    c.car.passenger = 'sent'
  }

  /** The queue as plain data. */
  snapshot (): DroidLiftSnapshot {
    return { queue: this.queue.slice() }
  }

  restore (s: DroidLiftSnapshot): void {
    this.queue = Snapshot.clone(s.queue)
  }
}
