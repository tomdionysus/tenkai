// The droids (notes/droids.md): ids 1 to 10, one per HUD slot, of eight models (FIGHTER 1-6, CLEANER, DR DROID).
// Like the aliens, each is an entity simulated coarsely while away from the view (one droid updated a tick, so
// each every 11 ticks, 16 units at a time) and a character with a record and movement scripts when near it
// (walking 1 unit a tick, fighting what it sees). Its only order is a room to go to; there it patrols.

import { StreamArea } from './StreamArea.ts'
import { DroidStates } from './DroidStates.ts'
import { DroidLift } from './DroidLift.ts'
import { Mover } from './Mover.ts'
import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type IsometricWorld from '../../../lib/IsometricWorld.ts'
import type { Body } from '../../../lib/IsometricWorld.ts'
import type { Lifts } from './Lifts.ts'
import type { DroidsData, Emit, MapPoint, MoveScripts, OfficerSight, ViewOrigin } from './types.ts'

const { MOVING, STANDBY, RETREAT, SHUTDOWN, DESTROYED, RIDING, QUEUE, BUILT, FLOATING, PATIENT, OPERATING, TO_PAD, CHARGING, ROGUE, FREE } = DroidStates
// A floating droid bobs (the original's table of bob offsets)
const BOB = [0, -1, -2, -3, -4, -3, -2, -1, 0, 1, 2, 3, 4, 3, 2, 1]

// The line tests of each facing, in order: ahead, the sides, behind (models 4-6 only)
const LOOKS = [[0, 1, 3, 2], [1, 2, 0, 3], [2, 3, 1, 0], [3, 0, 2, 1]]
// Zone 34, the elevator: a droid bound for the other deck queues for car 0 (notes/droidlift.md). Its waypoint
// is then 34 + its place in the queue, a point of the table of queue points: the head's in the shaft, the others 16
// apart along -X in the lobby corridor (4 upper, 13 lower; the same X and Y on both decks)
const ELEVATOR = 34

/** A droid being built at the factory: its model, its counter and the counter's target. */
export interface DroidBuild {
  type: number
  counter: number
  target: number
}

/**
 * A droid, ids 1 to 10: its model (null for none), state, zone, position, destination (`e`) and waypoint (`f`),
 * its health, power and morale, the cause of its report, and its record while near a view.
 */
export interface Droid {
  id: number
  model: number | null
  state: number
  zone: number
  x: number
  y: number
  z: number
  e: number
  f: number
  stats: number[]
  cause: number
  record: DroidRecord | null
  cooldown: number
  /** Its map position, kept while off screen. */
  mapX?: number
  mapY?: number
  /** The doctor and its patient, each the other's id. */
  partner?: number
  /** Being built at the factory. */
  building?: DroidBuild | null
}

/** A droid near a view: its record, body and movement. */
export interface DroidRecord {
  droid: Droid
  slot: number
  body: DroidBody
  mover: Mover
  delay: number
  axis: boolean
  f: number
  state: number
  /** Walking out of the elevator with collisions off. */
  leaving?: boolean
}

/** A droid with its record. */
export type OnScreenDroid = Droid & { record: DroidRecord }

/** A droid's body in the world. */
export interface DroidBody extends Body {
  droid?: boolean
  owner: Droid
  mover?: Mover
}

/** A character the droids' line tests see. */
export interface LineTarget {
  x: number
  y: number
  friend?: boolean
  alien?: boolean
  near: number
}

/** A droid a shot can hit. */
export interface DroidTarget {
  id: number
  x: number
  y: number
  z: number
  height: number
  hit: (shot: DroidShot) => void
}

/** A shot that hits a droid: its class (0 the officer's) and its direction. */
export interface DroidShot {
  cls: number
  dir: number
}

/** The alien record the droids look at. */
export interface DroidsAlienRecord {
  entity: { id: number, zone: number }
  state: number
  body: MapPoint
  mover: { anim: number }
}

/** An alien entity the droids fight off screen. */
export interface DroidsAlienEntity {
  id: number
  state: number
  zone: number
}

/** A character the aliens' walking rules move: a record (its body, movement and waypoint) or an entity. */
export interface DroidsAliens {
  data: { doors: number[][], patrol: number[][][] }
  random: { next (): number }
  levels: number[]
  counts: number[]
  records: (DroidsAlienRecord | null)[]
  entities: (DroidsAlienEntity | null | undefined)[]
  towards (r: DroidRecord, x: number, y: number, near: number): number
  nextZone (from: number, to: number): number
  stepTo (e: Droid, x: number, y: number): boolean
  patrol (e: Droid): void
  travel (e: Droid): unknown
  kill (e: DroidsAlienEntity): void
}

/** The lifts as the droids' elevator queue sees them (`boarding` the lifts never have, so never set). */
export type DroidLifts = Pick<Lifts, 'cars' | 'riders' | 'inElevatorDoor' | 'called'> & { boarding?: unknown }

/** What the droids ask of the station. */
export interface DroidsGame {
  /** The officer nearest a point, as the droids see him. */
  officer (at?: MapPoint): OfficerSight
  /** Every officer in play (optional: the officer alone without it). */
  officers? (): OfficerSight[]
  /** The views characters stream near (optional: the view alone without it). */
  views? (streaming: boolean): ViewOrigin[]
  view (): ViewOrigin
  /** Whether characters come on screen (optional, without `views`). */
  streaming? (): boolean
  project (x: number, y: number, z: number): MapPoint
  shots: { fire (x: number, y: number, z: number, facing: number, cls: number): unknown }
  emit: Emit
  /** The lifts, for the elevator queue (optional). */
  lifts? (): DroidLifts | null
  /** Whether droid `id` is watched on a map or information screen, and its last words then (optional). */
  speaking? (id: number): boolean
  lastWords? (d: Droid): unknown
}

/** The droids' fields a snapshot leaves out (links, the lists saved their own way) or never sees (the getter). */
type DroidsSkipped = 'data' | 'damage' | 'world' | 'aliens' | 'game' | 'scripts' | 'cleanerScripts' | 'list' | 'slots' | 'lift' | 'records'

/** A droid as a snapshot keeps it, with its record's plain state. */
export type DroidSnapshot = Copied<Droid, 'record'> & {
  record: (Copied<DroidRecord, 'droid' | 'body' | 'mover'> & { body: Copied<DroidBody, 'mover' | 'owner'>, mover: ReturnType<Mover['snapshot']> }) | null
}

/** The droids' state as plain data. */
export type DroidsSnapshot = ReturnType<Droids['snapshot']>

export class Droids {
  declare data: DroidsData
  declare damage: number[][]
  declare world: IsometricWorld
  declare aliens: DroidsAliens
  declare game: DroidsGame
  declare scripts: MoveScripts
  declare cleanerScripts: MoveScripts
  declare list: Droid[]
  declare cursor: number
  declare ticks: number
  /** Records 1-10, by slot (the droid in each). */
  declare slots: (Droid | null)[]
  declare lift: DroidLift
  declare slotAnim: number[]
  declare rogue: number
  declare padTaken: boolean

  /** Whether a droid has its record (it is near a view). */
  static onScreen (d: Droid): d is OnScreenDroid {
    return !!d.record
  }

  /** The queue point of waypoint f (34 the elevator's head in the shaft, then 16 apart along -X; beyond 44, the lower lobby's). */
  static queuePoint (f: number): [number, number] {
    return f === ELEVATOR ? [804, 770] : f <= 44 ? [800 - 16 * (f - ELEVATOR), 784] : [1292, 344]
  }

  /** The floor under a height: the upper deck's (896) from 792 up, else the lower's (0). */
  static floorOf (z: number): number {
    return z >= 792 ? 896 : 0
  }

  /**
   * @param data The exported droids.json
   * @param damage The damage rows per class (from aliens.json)
   * @param world
   * @param aliens For the shared walking rules (zone graph, door and patrol points) and their targets
   * @param game { officer(), view(), project(), shots, emit(name, data), ... }
   */
  constructor (data: DroidsData, damage: number[][], world: IsometricWorld, aliens: DroidsAliens, game: DroidsGame) {
    this.data = data
    this.damage = damage
    this.world = world
    this.aliens = aliens
    this.game = game
    this.scripts = { table: data.table, scripts: data.scripts }
    this.cleanerScripts = { table: data.table, scripts: data.cleanerScripts }
    this.list = []
    for (let id = 1; id <= 10; id++) {
      const e = data.entities[id]
      const model = data.models[id]
      this.list.push({
        id,
        model: model === 0xff ? null : model,
        state: model === 0xff ? FREE : e.state & 0x1f,
        zone: e.zone,
        x: e.x,
        y: e.y,
        z: e.z,
        e: e.e,
        f: e.f,
        stats: data.stats[id].slice(0, 3),
        cause: data.stats[id][3],
        record: null,
        cooldown: 0
      })
    }
    this.cursor = 0
    this.ticks = 0
    // Records 1-10, by slot, and each slot's last animation
    this.slots = new Array(10).fill(null)
    // The elevator queue (common/DroidLift.ts)
    this.lift = new DroidLift(this)
    this.slotAnim = new Array(10).fill(0)
    // Out of control: the count that grows while the droid factory has failed, and the recharge pad
    this.rogue = 0
    this.padTaken = false
  }

  /** The cleaner (model 7) in a zone that is at work (states 0, 1, 6), for the aliens it pulls in. */
  cleanerIn (zone: number): Droid | null {
    return this.list.find((d) => d.model === 7 && d.record && d.zone === zone && [MOVING, STANDBY, QUEUE].includes(d.state)) || null
  }

  get records (): DroidRecord[] {
    return this.list.map((d) => d.record).filter((r): r is DroidRecord => Boolean(r))
  }

  droid (id: number): Droid | undefined {
    return this.list[id - 1]
  }

  /** Give droid `id` the order to go to `zone`. */
  order (id: number, zone: number): void {
    const d = this.droid(id)
    if (!d || d.state === FREE || d.state === DESTROYED || d.model === null) return
    d.cause = 1
    if (d.zone === zone) {
      d.cause = 5
      if (d.state === MOVING) this.setState(d, STANDBY)
      return
    }
    // A riding droid rides on (its order waits for the other deck)
    if (d.state !== RIDING) this.setState(d, MOVING)
    d.f = d.zone
    d.e = zone
    if (d.record) d.record.f = d.zone
  }

  setState (d: Droid, s: number): void {
    d.state = s
    if (d.record) d.record.state = s
  }

  /**
   * One logic tick on its own, in the original's order (the game runs the phases itself, interleaved with the
   * aliens' and the officer's): streaming, off screen (after the aliens' six), on-screen AI (the character
   * update: combat, then the state routine), movement, cooldowns, and the station's rules (out of control
   * every 4 ticks, gravity).
   */
  tick (): void {
    this.beginTick()
    this.releaseFar()
    this.takeNear()
    this.offScreenPhase()
    this.aiPhase()
    this.movePhase()
    this.coolDown()
    this.stationPhase()
  }

  beginTick (): void {
    this.ticks++
  }

  // Off screen: one droid a tick in rotation over 0-10 (0, the officer, is not ours)
  offScreenPhase (): void {
    this.cursor = (this.cursor + 1) % 11
    const d = this.cursor ? this.droid(this.cursor) : null
    if (d && !d.record && d.state !== FREE) this.offScreen(d)
  }

  aiPhase (): void {
    for (const d of this.list) {
      if (!Droids.onScreen(d)) continue
      if (d.state === ROGUE ? !this.fightHostile(d) : !this.fight(d)) {
        this.onScreen(d)
        if (d.model === 8) this.findPatient(d)
        if (d.model === 7) this.clean(d)
      }
    }
  }

  movePhase (): void {
    for (const d of this.list) if (Droids.onScreen(d)) this.move(d)
  }

  coolDown (): void {
    for (const d of this.list) if (d.cooldown > 0) d.cooldown--
  }

  stationPhase (): void {
    if ((this.ticks & 3) === 0) this.control()
    this.gravity()
  }

  // ---- Streaming, as for the aliens

  // On screen, where its record is; off screen, its stored map position, refreshed only by its off-screen
  // update or a release, as the original streams by it
  where (d: Droid): MapPoint {
    if (!d.record && d.mapX === undefined) this.remap(d)
    return d.record ? this.game.project(d.record.body.x, d.record.body.y, d.record.body.z) : { x: d.mapX as number, y: d.mapY as number }
  }

  // As for the aliens (common/StreamArea.ts): records released beyond the view +-96, taken within +-64
  releaseFar (): void {
    const views = this.game.views ? this.game.views(false) : [this.game.view()]
    for (const d of this.list) {
      if (d.state === FREE || !Droids.onScreen(d)) continue
      const p = this.where(d)
      if (!views.some((v) => StreamArea.keeps(v, p))) this.release(d)
    }
  }

  takeNear (): void {
    const views = this.game.views ? this.game.views(true) : (this.game.streaming && !this.game.streaming() ? [] : [this.game.view()])
    if (!views.length) return
    for (const d of this.list) {
      if (d.state === FREE || d.record) continue
      const p = this.where(d)
      if (views.some((v) => StreamArea.takes(v, p))) this.take(d)
    }
  }

  // As for the aliens: the first free record of 1-10; refused inside a rectangle that stops it; it
  // stands (command 0 with $80) facing as the slot's last character did
  take (d: Droid): void {
    const slot = this.slots.indexOf(null)
    if (slot < 0) return
    // Characters stop each other within 4 in X and Y and 32 in Z, edges included
    const body: DroidBody = this.world.addBody({ x: d.x, y: d.y, z: d.z, size: [5, 5, 33] as [number, number, number], droid: true, owner: d })
    if (!this.world.move(body, 0, 0, 0).moved) {
      this.world.removeBody(body)
      return
    }
    const mover = new Mover(d.model === 7 ? this.cleanerScripts : this.scripts, this.world, body)
    mover.anim = this.slotAnim[slot] & 3
    mover.frame = 2
    body.mover = mover
    d.record = { droid: d, slot, body, mover, delay: 0, axis: false, f: d.f, state: d.state }
    this.slots[slot] = d
    this.restart(d.record, 0)
  }

  remap (d: Droid): void {
    const p = this.game.project(d.x, d.y, d.z)
    d.mapX = p.x
    d.mapY = p.y
  }

  release (d: OnScreenDroid): void {
    const r = d.record
    this.slots[r.slot] = null
    this.slotAnim[r.slot] = r.mover.anim
    d.x = r.body.x; d.y = r.body.y; d.z = r.body.z
    this.remap(d)
    d.f = r.f
    this.world.removeBody(r.body)
    ;(d as Droid).record = null
  }

  rezone (d: Droid, x: number, y: number, z: number): void {
    const region = this.world.regionAt(x, y, z)
    if (region && region.id !== undefined) d.zone = region.id as number
  }

  restart (r: DroidRecord, c: number): void {
    r.mover.command = c
    r.mover.changed = true
  }

  // ---- On screen

  // A fighting model (1-6) in states 0, 1 or 6 looks along its lines for the nearest character; an
  // alien there is a target (turn to it, or shoot if facing it), a friend blocks that line. Returns whether it
  // took over the tick.
  fight (d: OnScreenDroid): boolean {
    const r = d.record
    if (d.model === null || d.model > 6 || ![MOVING, STANDBY, 6].includes(d.state) || r.delay) return false
    if (r.mover.anim === 8) return false
    const facing = r.mover.anim & 3
    const looks = LOOKS[facing].slice(0, d.model >= 4 ? 4 : 3)
    const others = this.characters(d)
    for (const look of looks) {
      const t = this.nearest(r.body, look, others)
      if (!t || !t.alien) continue
      const c = look === facing ? 5 : look + 1
      if (c !== (r.mover.command & 0x7f)) this.restart(r, c)
      return true
    }
    return false
  }

  // Every character on screen but `d` that the line tests see: the officer, the droids
  // and the aliens of the first five alien slots (records 11-15; the last three are never seen, the tests' last
  // record being 15),
  // except any in animation 8 (exploding, dying, splatting). No walls and no height are tested: an alien beyond a
  // wall, in line, is a target, and the droid shoots at the wall.
  characters (d: Droid): LineTarget[] {
    const out: LineTarget[] = []
    for (const o of this.game.officers ? this.game.officers() : [this.game.officer()]) {
      if (o.alive && o.exposed) out.push({ x: o.x, y: o.y, friend: true, near: 4 })
    }
    for (const x of this.list) {
      if (x !== d && x.record && x.state !== FREE && x.record.mover.anim !== 8) out.push({ x: x.record.body.x, y: x.record.body.y, friend: true, near: 4 })
    }
    this.aliens.records.slice(0, 5).forEach((a) => {
      if (a && a.mover.anim !== 8) out.push({ x: a.body.x, y: a.body.y, alien: true, near: 2 })
    })
    return out
  }

  // The nearest of `others` beyond `from` along direction `look`, within its `near` of the line
  nearest (from: MapPoint, look: number, others: LineTarget[]): LineTarget | null {
    let best: LineTarget | null = null
    let bestDistance = Infinity
    for (const t of others) {
      let along: number, across: number
      switch (look) {
        case 0: along = t.x - from.x; across = t.y - from.y; break
        case 1: along = t.y - from.y; across = t.x - from.x; break
        case 2: along = from.x - t.x; across = t.y - from.y; break
        case 3: along = from.y - t.y; across = t.x - from.x; break
        default: along = NaN; across = NaN
      }
      if (along <= 0 || Math.abs(across) > t.near) continue
      // The later of two at the same distance wins, as in the original's scan
      if (along <= bestDistance) {
        bestDistance = along
        best = t
      }
    }
    return best
  }

  onScreen (d: OnScreenDroid): void {
    const r = d.record
    if (r.delay > 0) {
      r.delay--
      return
    }
    this.rezone(d, r.body.x, r.body.y, r.body.z)
    switch (d.state) {
      case MOVING:
      case RETREAT: return this.walk(d)
      case STANDBY: return this.patrol(d)
      case SHUTDOWN:
        this.restart(r, 0)
        r.delay = 1
        return
      case DESTROYED:
        if (r.mover.anim !== 8) {
          r.mover.anim = 8
          this.restart(r, 0)
        }
        return
      case BUILT:
        r.mover.anim = 2
        r.mover.setCommand(0)
        return
      case QUEUE: return this.lift.queued(d)
      case RIDING: return this.lift.ride(d)
      case FLOATING: return this.float(d)
      case PATIENT: return this.waitForDoctor(d)
      case OPERATING: return this.operate(d)
      case TO_PAD: return this.toPad(d)
      case CHARGING: return this.charge(d)
      case ROGUE:
        // A random walk: a new direction with probability 1/16 a tick
        if ((this.aliens.random.next() & 15) === 0) this.restart(r, (this.aliens.random.next() & 3) + 1)
    }
  }

  // ---- Gravity

  // At gravity 24 or less every droid but a cleaner (and those destroyed, riding or being built) floats; above 32
  // they stand by where they are, their orders lost
  gravity (): void {
    const level = this.aliens.levels[2]
    if (level > 24) return
    for (const d of this.list) {
      if (d.state === FREE || d.model === 7 || [DESTROYED, 5, BUILT, FLOATING].includes(d.state)) continue
      if (d.record && d.id > 7) continue
      this.setState(d, FLOATING)
    }
  }

  float (d: OnScreenDroid): void {
    const r = d.record
    const floor = Droids.floorOf(r.body.z)
    if (this.aliens.levels[2] > 32) {
      r.body.z = floor
      this.setState(d, STANDBY)
      return
    }
    r.body.z = floor + 6 + BOB[this.ticks & 15]
    if (!(r.mover.command & 0x7f)) this.restart(r, (d.id & 3) + 1)
  }

  // ---- Out of control (every 4 ticks)

  // While the droid factory has failed (level 1) the count grows to 360; droids 1 .. count / 32 - 1 go out of
  // control, one more every 32 steps (message 54); above level 16 it falls again and they come back (message 55)
  control (): void {
    const level = this.aliens.levels[3]
    if (level === 1) {
      if (this.rogue < 360) this.rogue++
      const n = (this.rogue >> 5) - 1
      for (const d of this.list) {
        if (d.id <= n && d.state !== FREE && ![DESTROYED, 5, BUILT, FLOATING, ROGUE].includes(d.state)) this.setState(d, ROGUE)
      }
      if ((this.rogue & 31) === 0 && n >= 1 && this.droid(n) && (this.droid(n) as Droid).state !== FREE) this.game.emit('message', { id: 54, param: n })
    } else if (level > 16 && this.rogue > 0) {
      this.rogue--
      const n = (this.rogue >> 5) - 1
      for (const d of this.list) if (d.state === ROGUE && d.id > n) this.setState(d, STANDBY)
      if ((this.rogue & 31) === 31 && this.rogue >> 5 >= 1) this.game.emit('message', { id: 55, param: this.rogue >> 5 })
    }
  }

  // Out of control: the same line tests over the officer and the droids only, so it shoots its own side
  fightHostile (d: OnScreenDroid): boolean {
    const r = d.record
    if (d.model === null || d.model > 6 || d.cooldown || r.mover.anim === 8) return false
    const facing = r.mover.anim & 3
    const others = this.characters(d).filter((t) => t.friend).map((t) => Object.assign({}, t, { alien: true }))
    for (const look of LOOKS[facing].slice(0, d.model >= 4 ? 4 : 3)) {
      const t = this.nearest(r.body, look, others)
      if (!t) continue
      const c = look === facing ? 5 : look + 1
      if (c !== (r.mover.command & 0x7f)) this.restart(r, c)
      return true
    }
    return false
  }

  // ---- The doctor (model 8, notes/droids.md 5.1)

  // In states 0, 1 and 6 it looks for a droid on screen with any value below 128, and links to it
  findPatient (d: Droid): void {
    if (![MOVING, STANDBY, QUEUE].includes(d.state)) return
    const p = this.list.find((x) => x !== d && x.record && x.id <= 7 && x.model && ![PATIENT, OPERATING, DESTROYED, FREE].includes(x.state) && x.stats.some((v) => v < 128))
    if (!p) return
    this.setState(p, PATIENT)
    this.setState(d, OPERATING)
    p.partner = d.id
    d.partner = p.id
  }

  waitForDoctor (d: OnScreenDroid): void {
    const doc = this.droid(d.partner as number)
    this.restart(d.record, 0)
    if (!doc || doc.state !== OPERATING) this.setState(d, STANDBY)
  }

  // Walk to the patient within 2, then +1 a tick to each of its values up to 192; done, both stand by
  operate (d: OnScreenDroid): void {
    const p = this.droid(d.partner as number)
    const r = d.record
    if (!p || p.state !== PATIENT || !p.record) {
      this.setState(d, STANDBY)
      return
    }
    const c = this.aliens.towards(r, p.record.body.x, p.record.body.y, 2)
    if (c) {
      if (c !== (r.mover.command & 0x7f)) this.restart(r, c)
      return
    }
    this.restart(r, 0)
    let raised = false
    for (let i = 0; i < 3; i++) {
      if (p.stats[i] <= 192) {
        p.stats[i]++
        raised = true
      }
    }
    if (!raised) {
      p.cause = 6
      this.setState(p, STANDBY)
      this.setState(d, STANDBY)
    }
  }

  // ---- The recharge pad (zone 15, notes/droids.md 4.3)

  toPad (d: OnScreenDroid): void {
    const r = d.record
    if (this.padTaken) return this.setState(d, STANDBY)
    const [x, y] = this.data.pad
    const c = this.aliens.towards(r, x, y, 2)
    if (c) {
      if (c !== (r.mover.command & 0x7f)) this.restart(r, c)
      return
    }
    this.restart(r, 0)
    this.setState(d, CHARGING)
    this.padTaken = true
  }

  // On the pad: +2 to each value a tick (to 255); when all three were at 254 or more, stand by and free the pad
  charge (d: Droid): void {
    this.padTaken = true
    if (d.record) {
      d.record.body.x = this.data.pad[0]
      d.record.body.y = this.data.pad[1]
      this.restart(d.record, 0)
    }
    const full = d.stats.every((v) => v >= 254)
    d.stats = d.stats.map((v) => Math.min(255, v + 2))
    if (full) {
      this.setState(d, STANDBY)
      this.padTaken = false
    }
  }

  // ---- The cleaner (model 7, notes/droids.md 5.3)

  // At work, it turns the aliens of its zone (states 2, 3, 6) to flying at it, and spins while it sucks
  clean (d: OnScreenDroid): void {
    if (![MOVING, STANDBY, QUEUE].includes(d.state) || d.record.mover.anim === 8) return
    let any = false
    for (const a of this.aliens.records) {
      if (!a || a.entity.id <= 13 || a.entity.zone !== d.zone || ![2, 3, 6].includes(a.state)) continue
      a.state = 6
      any = true
    }
    const m = d.record.mover
    if (any && (m.command & 0x7f) < 5 && m.anim <= 7) this.restart(d.record, (m.command & 0x7f) + 5)
  }

  /** An alien reached the cleaner: it costs 6 health, 4 power and 6 morale. */
  swallowed (d: Droid): void {
    d.stats[1] = Math.max(0, d.stats[1] - 4)
    d.stats[2] = Math.max(0, d.stats[2] - 6)
    d.stats[0] -= 6
    if (d.stats[0] < 0) {
      d.stats[0] = 0
      this.setState(d, DESTROYED)
      this.game.emit('message', { id: 28, param: d.id })
    }
  }

  // Towards the destination through the zones' door points, within 4
  // On to the next zone's door point, within 4; or, for the other deck, into the elevator queue and on
  // to its queue point, within 1, where it waits (state 6) at the point of its current place
  walk (d: OnScreenDroid): void {
    const r = d.record
    if (d.zone === d.e) return this.arrive(d)
    if (r.f & 0x80) {
      const next = this.aliens.nextZone(d.zone, d.e)
      if (next < 0) return
      r.f = next === ELEVATOR ? this.lift.join(d) : next
    }
    const queued = r.f >= ELEVATOR && r.f < 0x80
    const [x, y] = queued ? Droids.queuePoint(r.f) : this.aliens.data.doors[r.f]
    const c = this.aliens.towards(r, x, y, queued ? 1 : 4)
    if (c) {
      if (c !== (r.mover.command & 0x7f)) this.restart(r, c)
      return
    }
    if (r.f === d.e || d.zone === d.e) return this.arrive(d)
    if (queued) {
      // At a queue point: its place now (the queue may have moved up since it set out)
      const place = this.lift.place(d.id, 11)
      if (place >= 0) {
        this.setState(d, QUEUE)
        r.f = ELEVATOR + place
        this.restart(r, 0)
        return
      }
      // Not in the queue any more: plan again at once, which joins it at the tail
      this.setState(d, MOVING)
      r.f = 0xff
      return this.walk(d)
    }
    r.f = 0xff
  }

  // ---- The elevator queue (notes/droidlift.md)

  arrive (d: Droid): void {
    this.setState(d, STANDBY)
    if (d.record) {
      d.record.f = 0
      this.restart(d.record, 0)
    }
    d.f = 0
  }

  // Round the four patrol points of its zone, within 4
  patrol (d: OnScreenDroid): void {
    const r = d.record
    // In the recharge unit (zone 15) with the pad free and any value below 128: to the pad
    if (d.zone === 15 && !this.padTaken && d.stats.some((v) => v < 128)) {
      this.setState(d, TO_PAD)
      this.restart(r, 0)
      return
    }
    const p = this.aliens.data.patrol[d.zone]
    if (!p) return
    const [x, y] = p[r.f & 3]
    const c = this.aliens.towards(r, x, y, 4)
    if (c) {
      if (c !== (r.mover.command & 0x7f)) this.restart(r, c)
    } else r.f = (r.f + 1) & 3
  }

  // The record's script, its events (firing, the end of the destroyed spin) and walls
  move (d: OnScreenDroid): void {
    const r = d.record
    const m = r.mover
    m.tick()
    // Off the elevator: collisions come back at the end of the first script cycle after the AI delay (event 7)
    if (r.leaving && m.ended && r.delay === 0) {
      r.leaving = false
      m.ghost = false
    }
    if (d.zone <= 33) this.rezone(d, r.body.x, r.body.y, r.body.z)
    // (what blocks a step in the station's world is a body)
    if (m.blocked && m.blocker) this.bump(d, m.blocker as Body)
    else if (m.blocked) {
      // Ids up to 11: turn back while stunned, else try the other axis first
      if (r.delay > 6) this.restart(r, (((m.command - 1) ^ 2) & 3) + 1)
      else r.axis = !r.axis
    }
    // Shooting scripts fire at their end (event 1): models 1-3 every 5 ticks, 4-6 every 3
    const model = d.model as number
    if (m.script && (m.script.flags & 0xf0) === 0x10 && model <= 6 && !d.cooldown && d.state !== DESTROYED) {
      const cls = model <= 3 ? 1 : 2
      if (this.game.shots.fire(r.body.x, r.body.y, r.body.z, m.facing, cls)) {
        d.cooldown = model <= 3 ? 5 : 3
        this.game.emit('sound', { id: cls === 1 ? 0x12 : 0x14 })
      }
    }
    if (m.ended && m.script && (m.script.flags >> 4) === 6) this.remove(d)
  }

  // A droid's step stopped by the officer or another droid: it is held 10 ticks ($A in +5).
  // When the other is walking (a command other than 0 and 5) and not facing it, that is all; otherwise
  // it is given the command to its side, ((animation - 3) & 3) + 1, unless that is its command
  // already, reversed with the other axis tried when it was held already (8 or more), so it steps out of the
  // way. A standby droid also moves on to its next patrol point (+3). The medic against its patient repairs
  // it instead, which operate() does.
  bump (d: OnScreenDroid, other: Body): void {
    const r = d.record
    const m = r.mover
    const owner = other.owner as { id?: number } | undefined
    if (d.state === OPERATING && owner && owner.id === d.partner) return
    const o = other.mover as Mover | undefined
    const c = o ? o.command & 0x7f : 0
    const held = r.delay
    r.delay = 10
    if (o && c !== 0 && c !== 5 && ((o.anim & 3) ^ 2) !== m.anim) return
    if (m.anim === 8) return
    let n = ((m.anim - 3) & 3) + 1
    if (n === m.command && !m.changed) return
    if (held >= 8) {
      if (d.state === STANDBY) r.f = (r.f + 1) & 0xff
      r.axis = !r.axis
      n = (((n - 1) ^ 2) & 3) + 1
    }
    this.restart(r, n)
  }

  // A destroyed droid's spin is over: the slot is free again
  remove (d: Droid): void {
    if (d.record) {
      this.world.removeBody(d.record.body)
      this.slots[d.record.slot] = null
      this.slotAnim[d.record.slot] = d.record.mover.anim
    }
    d.record = null
    d.state = FREE
    d.model = null
  }

  // ---- Hits

  /** The droids a shot can hit. */
  targets (): DroidTarget[] {
    return this.list.filter((d): d is OnScreenDroid => Droids.onScreen(d) && d.state !== DESTROYED && d.state !== FREE).map((d) => ({
      id: d.id,
      x: d.record.body.x,
      y: d.record.body.y,
      z: d.record.body.z,
      height: 32,
      hit: (shot: DroidShot) => this.hit(d, shot)
    }))
  }

  // Any shot takes the model's damage; the officer's also turns the droid to face him, and its
  // cause becomes 2, so it asks why ("WHY ARE YOU SHOOTING AT ME?")
  hit (d: OnScreenDroid, shot: DroidShot): void {
    if (shot.cls === 0) {
      d.cause = 2
      const face = (shot.dir ^ 2) + 1
      this.restart(d.record, face)
      d.record.delay = 15
    }
    this.hurt(d)
  }

  // The model's damage row taken from health, power and morale, stopping at the first to run out. Off
  // screen (`offScreen`), a droid being watched on the map or information screen says its last words
  // instead of the message (its report with reason 2), and a retreat on the lower deck posts nothing.
  hurt (d: Droid, rows: number[] = this.damage[d.model as number], offScreen = false): void {
    const post = (id: number): void => {
      if (offScreen && this.game.speaking && this.game.speaking(d.id)) this.game.lastWords!(d)
      else this.game.emit('message', { id, param: d.id })
    }
    for (let i = 0; i < 3; i++) {
      d.stats[i] -= rows[i]
      if (d.stats[i] >= 0) continue
      d.stats[i] = 0
      if (i === 0) {
        this.setState(d, DESTROYED)
        post(28)
        this.game.emit('sound', { id: 0x83, channel: 3 })
        if (!d.record) this.remove(d)
      } else if (i === 1) {
        this.setState(d, SHUTDOWN)
        post(29)
      } else {
        this.setState(d, RETREAT)
        const upper = d.zone <= 16
        d.e = upper ? 8 : 25
        d.f = 0xff
        if (d.record) d.record.f = 0xff
        if (upper || !offScreen) post(30)
      }
      return
    }
  }

  // ---- Off screen (one update every 11 ticks; fights with the aliens of its zone)

  offScreen (d: Droid): void {
    switch (d.state) {
      case MOVING:
      case RETREAT:
        if (this.travel(d)) this.arrive(d)
        break
      case QUEUE:
        this.lift.queuedOff(d)
        break
      case RIDING: {
        // On its updates only, the car's position (no rider offset)
        const lifts = this.game.lifts && this.game.lifts()
        if (lifts) Object.assign(d, { x: lifts.cars[0].x, y: lifts.cars[0].y, z: lifts.cars[0].z })
        d.zone = ELEVATOR
        this.remap(d)
        return this.attrition(d)
      }
      case STANDBY:
        if (d.zone === 15 && !this.padTaken && d.stats.some((v) => v < 128)) {
          d.state = TO_PAD
          break
        }
        this.aliens.patrol(d)
        if (d.model === 8) this.findPatientOff(d)
        break
      case DESTROYED:
        this.remove(d)
        return
      case FLOATING:
        if (this.aliens.levels[2] > 32) {
          d.z = Droids.floorOf(d.z)
          d.state = STANDBY
        }
        break
      case TO_PAD:
        if (this.padTaken) d.state = STANDBY
        else if (!this.aliens.stepTo(d, this.data.pad[0], this.data.pad[1])) {
          d.state = CHARGING
          this.padTaken = true
        }
        break
      case CHARGING:
        this.charge(d)
        break
      case PATIENT: {
        const doc = this.droid(d.partner as number)
        if (!doc || doc.state !== OPERATING || doc.zone !== d.zone) d.state = STANDBY
        break
      }
      case OPERATING: {
        // Off screen: 16 units an update to the patient, then +8 an update to each value up to 192
        const p = this.droid(d.partner as number)
        if (!p || p.state !== PATIENT || p.zone !== d.zone || p.record) {
          d.state = STANDBY
          break
        }
        if (this.aliens.stepTo(d, p.x, p.y)) break
        let raised = false
        for (let i = 0; i < 3; i++) {
          if (p.stats[i] <= 192) {
            p.stats[i] = Math.min(255, p.stats[i] + 8)
            raised = true
          }
        }
        if (!raised) {
          p.cause = 6
          p.state = STANDBY
          d.state = STANDBY
        }
        break
      }
      case ROGUE: {
        // Hunting the nearest officer: across the zones to his, then at him; on the other deck, patrolling
        const o = this.game.officer(d)
        if (o.zone === undefined || (o.zone <= 16) !== (d.zone <= 16)) {
          this.aliens.patrol(d)
          break
        }
        if (d.zone === o.zone) {
          this.aliens.stepTo(d, o.x, o.y)
          break
        }
        if (d.e !== o.zone) {
          d.e = o.zone
          d.f = d.zone
        }
        this.aliens.travel(d)
        break
      }
    }
    this.rezone(d, d.x, d.y, d.z)
    this.remap(d)
    this.attrition(d)
  }

  // The off-screen walk for a droid: towards its destination a door point at a time, 16 units an update; for the other deck
  // into the elevator queue and to its queue point. Returns true on arrival.
  travel (d: Droid): boolean {
    if (d.e === d.zone) {
      d.f = 0
      return true
    }
    if (d.f & 0x80) {
      const next = this.aliens.nextZone(d.zone, d.e)
      if (next < 0) return false
      d.f = next === ELEVATOR ? this.lift.join(d) : next
    }
    const queued = d.f >= ELEVATOR && d.f < 0x80
    const [x, y] = queued ? Droids.queuePoint(d.f) : this.aliens.data.doors[d.f]
    if (this.aliens.stepTo(d, x, y)) return false
    if (queued) {
      const place = this.lift.place(d.id, 11)
      if (place >= 0) {
        d.state = QUEUE
        d.f = ELEVATOR + place
      } else {
        d.state = MOVING
        d.f = 0xff
      }
      return false
    }
    if (d.f === d.e) {
      d.zone = d.f
      d.f = 0
      return true
    }
    d.zone = d.f
    d.f = 0xff
    return false
  }

  // Off screen: a doctor in its zone links to a droid there, not on screen, with any value below 128
  findPatientOff (d: Droid): void {
    const p = this.list.find((x) => x !== d && !x.record && x.model && x.zone === d.zone && ![PATIENT, OPERATING, DESTROYED, FREE].includes(x.state) && x.stats.some((v) => v < 128))
    if (!p) return
    p.state = PATIENT
    d.state = OPERATING
    p.partner = d.id
    d.partner = p.id
  }

  // With aliens in its zone (c = 2 an alien, at most 8), a fighting model kills one with probability 1/2
  // (15 points), and the droid takes (m0 x c, m1, m2 x c), or 8 x c on health if the alien hunts
  attrition (d: Droid): void {
    if (![0, 1, 2, 3, 8, 9, 10, 11, 12].includes(d.state)) return
    const c = Math.min(8, this.aliens.counts[d.zone] || 0)
    if (!c) return
    // The first entity from id 11 in its zone in state 2, 3 (fought) or 4 (hunting: 8 x c on health), on screen
    // or not
    const first = this.aliens.entities.find((a): a is DroidsAlienEntity => !!a && a.id >= 11 && a.state !== 0xff && a.zone === d.zone && a.state >= 2 && a.state <= 4)
    if (!first) return
    const [kills, m0, m1, m2] = this.data.fight[d.model as number]
    if (first.state !== 4) {
      // A fighting model kills it when the random number's low byte is below 128 (15 points)
      if (kills && !(this.aliens.random.next() & 0x80)) {
        this.aliens.kill(first)
      }
      d.cause = 3
    }
    this.hurt(d, first.state === 4 ? [8 * c, 0, 0] : [m0 * c, m1, m2 * c], true)
  }

  /** The droids' state as plain data: each droid with its record near the view (its movement script and body). */
  snapshot (): Copied<Droids, DroidsSkipped> & { queue: number[], slots: (number | null)[], list: DroidSnapshot[] } {
    const s = Snapshot.copy<Droids, DroidsSkipped>(this, ['data', 'damage', 'world', 'aliens', 'game', 'scripts', 'cleanerScripts', 'list', 'slots', 'lift'])
    const queue = this.lift.snapshot().queue
    const slots = this.slots.map((d) => d ? d.id : null)
    const list: DroidSnapshot[] = this.list.map((d) => Object.assign(Snapshot.copy<Droid, 'record'>(d, ['record']), {
      record: d.record
        ? Object.assign(Snapshot.copy<DroidRecord, 'droid' | 'body' | 'mover'>(d.record, ['droid', 'body', 'mover']), {
          body: Snapshot.copy<DroidBody, 'mover' | 'owner'>(d.record.body, ['mover', 'owner']),
          mover: d.record.mover.snapshot()
        })
        : null
    }))
    return Object.assign(s, { queue, slots, list })
  }

  /** Puts the droids back as a snapshot says. The records' bodies are made here; the station puts them in its world. */
  restore (s: DroidsSnapshot): void {
    Object.assign(this, Snapshot.copy(s, ['list', 'slots', 'queue']))
    this.lift.restore({ queue: s.queue })
    this.list = s.list.map((x) => {
      const d: Droid = Object.assign(Snapshot.copy(x, ['record']), { record: null })
      const r = x.record
      if (r) {
        const body: DroidBody = Object.assign(Snapshot.clone(r.body), { owner: d })
        const mover = new Mover(d.model === 7 ? this.cleanerScripts : this.scripts, this.world, body)
        mover.restore(r.mover)
        body.mover = mover
        // (the record's droid, body and mover were left out when it was saved)
        d.record = Object.assign(Snapshot.copy(r, ['body', 'mover']), { droid: d, body, mover })
      }
      return d
    })
    this.slots = s.slots.map((id) => id === null ? null : this.list.find((d) => d.id === id) || null)
  }
}
