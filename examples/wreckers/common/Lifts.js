// The lifts, as the original runs them (the cars, the stops, boarding, riding and arrival; notes/lifts.md).
// Five cars: car 0 the elevator between the decks, cars 1 to 4 shuttles
// along them. Ten stops, two per car, at its ends A and B.
//
// Each officer waits, boards and rides on his own (his rider state, by his number: 0 Tweddell, 1 Hambleton,
// 2 Knight); a car carries one officer at a time, or a droid. With one officer this is the original's rule exactly.

import { Snapshot } from './Snapshot.js'

const WAIT = 24 // ticks standing still in a stop's doorway before the car is boarded

export class Lifts {
  /**
   * @param {object} data The exported lifts.json
   * @param {function} onDoor Called as onDoor(stop, open, k) to show a stop's door open or closed (k: the officer)
   * @param {object} droidQueue The droids' elevator queue: `queueEmpty()` (neither a head nor a second: both
   *   places in the queue free) and `onDroidOff(id, car, rider, mapZ)` (car 0 puts a droid off)
   */
  constructor (data, onDoor = () => {}, droidQueue = {}) {
    this.stops = data.stops
    this.paths = data.paths
    this.riders = data.riders
    this.cars = data.cars.map((c) => ({ shuttle: c.shuttle, x: c.start[0], y: c.start[1], z: c.start[2], end: 'B', moving: false, passenger: null, officer: null }))
    this.onDoor = onDoor
    // Each officer's waiting count, boarding ({ stop } while he walks to the boarding point) and riding ({ car })
    this.rider = {}
    this.stopFor = {} // rectangle type -> stop number
    this.stops.forEach((s, i) => { this.stopFor[s.type] = i })
    // The officer in the elevator's doorway this tick (the doorway flag: cleared as his movement starts, so the
    // droids' AI sees the tick before's), and having called the elevator (the call flag: until he boards it)
    this.inElevatorDoor = false
    this.called = false
    // Whether the droids' elevator queue has neither a head nor a second (both places free), and what
    // to do when car 0 puts a droid off: set by the game (src/droids.js)
    this.queueEmpty = droidQueue.queueEmpty || (() => true)
    this.onDroidOff = droidQueue.onDroidOff || (() => {})
  }

  /** Officer k's rider state: { waited, boarding, riding }. */
  riderOf (k) {
    if (!this.rider[k]) this.rider[k] = { waited: 0, boarding: null, riding: null }
    return this.rider[k]
  }

  /** Whether officer k is boarding or riding, when his own movement is not his to control. */
  busy (k) {
    const r = this.rider[k]
    return !!(r && (r.boarding || r.riding))
  }

  /** The car officer k rides ({ car }), or null. */
  riding (k) {
    const r = this.rider[k]
    return r ? r.riding : null
  }

  /**
   * Officer k stands in a stop's doorway this tick (the rectangle handler for types 1 and 3-11).
   * @param {number} type The rectangle type
   * @param {boolean} still Whether he is standing still (no command)
   * @param {number} k The officer
   */
  inDoorway (type, still, k) {
    const stop = this.stopFor[type]
    if (stop === undefined || this.busy(k)) return
    const s = this.stops[stop]
    const car = this.cars[s.car]
    const rider = this.riderOf(k)
    if (s.car === 0) this.inElevatorDoor = true
    this.onDoor(stop, still, k)
    rider.waited = still ? rider.waited + 1 : 0
    if (rider.waited < WAIT) return
    rider.waited = WAIT
    if (s.car === 0) {
      // Car 0 carrying a droid: wait; otherwise the elevator is called for him, a car sent for a droid
      // claimed (the call flag set, passenger $F)
      if (typeof car.passenger === 'number') {
        this.inElevatorDoor = false
        this.called = false
        return
      }
      this.called = true
      if (car.passenger === 'sent') car.passenger = null
    }
    if (!car.moving && car.end === s.end && car.passenger === null) {
      rider.boarding = { stop }
      rider.waited = 0
      this.onDoor(stop, false, k)
    }
  }

  /**
   * One tick of the cars, before the characters move. `officers` are the officers in play, in player order, each
   * { k, mapX, mapY, steer } (steer: his joystick-style direction while riding: 'up', 'down', 'left', 'right' or
   * null). An idle car comes to the first of them that is not riding. Returns the officers put off this tick:
   * [{ k, arrived: { x, y, z, anim, command } }].
   */
  tick (officers) {
    const events = []
    const walking = officers.filter((o) => !this.riding(o.k))
    this.cars.forEach((car, i) => {
      const path = this.paths[i]
      // An idle, empty car drives itself to the end nearer the officer: the elevator only when he has called it or
      // no droid is at the head of the queue or second (a car sent for a droid, passenger 'sent', waits)
      const player = walking[0]
      if (player && !car.moving && car.passenger === null && (car.shuttle || this.called || this.queueEmpty())) {
        const want = car.shuttle ? (player.mapX > 1960 ? 'A' : 'B') : (player.mapY > 1144 ? 'A' : 'B')
        if (want !== car.end) { car.end = want; car.moving = true }
      }
      // The officer riding steers his own car: the elevator up and down, a shuttle left and right
      const steer = car.passenger === 'player' ? (officers.find((o) => o.k === car.officer) || {}).steer : null
      if (car.passenger === 'player' && steer) {
        if (!car.shuttle && (steer === 'up' || steer === 'down')) { car.end = steer === 'up' ? 'B' : 'A'; car.moving = true }
        if (car.shuttle && (steer === 'left' || steer === 'right')) { car.end = steer === 'left' ? 'B' : 'A'; car.moving = true }
      }
      if (!car.moving) return
      const mapZ = car.z
      const sign = car.end === 'A' ? 1 : -1
      car.x += path.step[0] * sign
      car.y += path.step[1] * sign
      car.z += path.step[2] * sign
      const [ex, ey, ez] = path[car.end]
      const arrived = car.end === 'A' ? (car.x <= ex && car.y >= ey && car.z <= ez) : (car.x >= ex && car.y <= ey && car.z >= ez)
      if (!arrived) return
      car.x = ex; car.y = ey; car.z = ez
      car.moving = false
      if (car.passenger === 'player') {
        // Put off at the car's position, rounded, walking out with the arrival command
        const rider = this.riders[i * 2 + (car.end === 'B' ? 1 : 0)]
        events.push({
          k: car.officer,
          arrived: {
            x: (car.x + rider.offset[0]) & ~3,
            y: (car.y + rider.offset[1]) & ~3,
            z: (car.z + rider.offset[2]) & ~15,
            anim: rider.arrive[0],
            command: rider.arrive[1] & 0x7f
          }
        })
        this.riderOf(car.officer).riding = null
        car.passenger = null
        car.officer = null
      } else if (typeof car.passenger === 'number') {
        // A droid: put off by the game; the car is then at rest and empty
        this.onDroidOff(car.passenger, car, this.riders[i * 2 + (car.end === 'B' ? 1 : 0)], mapZ)
        car.passenger = null
      }
    })
    return events
  }

  /**
   * While officer k boards: the command that walks him toward the boarding point (X first, within 4 units), or
   * 'board' when he is there and boards. Returns null when he is not boarding.
   */
  boardingCommand (x, y, k) {
    const r = this.rider[k]
    if (!r || !r.boarding) return null
    const s = this.stops[r.boarding.stop]
    const car = this.cars[s.car]
    if (car.moving || car.end !== s.end || car.passenger !== null) { r.boarding = null; return 0 }
    const [bx, by] = s.board
    if (Math.abs(bx - x) > 4) return bx > x ? 1 : 3
    if (Math.abs(by - y) > 4) return by > y ? 2 : 4
    // Board: the car sets off for its other end with the player aboard
    car.passenger = 'player'
    car.officer = k
    car.end = car.end === 'A' ? 'B' : 'A'
    car.moving = true
    r.riding = { car: s.car }
    r.boarding = null
    if (s.car === 0) this.called = false
    return 'board'
  }

  /** While officer k rides: where he is, from his car and the rider record for its direction. */
  riderPosition (k) {
    const r = this.rider[k]
    if (!r || !r.riding) return null
    const i = r.riding.car
    const car = this.cars[i]
    const rider = this.riders[i * 2 + (car.end === 'B' ? 1 : 0)]
    return { x: car.x + rider.offset[0], y: car.y + rider.offset[1], z: car.z + rider.offset[2], anim: rider.ride[0], command: rider.ride[1] & 0x7f }
  }

  snapshot () {
    return Snapshot.copy(this, ['stops', 'paths', 'riders', 'stopFor', 'onDoor', 'queueEmpty', 'onDroidOff'])
  }

  restore (s) {
    Object.assign(this, Snapshot.clone(s))
  }
}
