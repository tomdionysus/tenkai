// An officer in the station, as the station runs him: Tweddell, Hambleton or Knight (his number, `k`: 0, 1, 2), his
// character (stats, hits, death, his shots: PlayerOfficer), his body and movement scripts, and what moves him
// besides his own command: the lifts, the hatches and airlocks, the outside (his own suit and spray), the
// Battlepod, the cryo pods. While a player plays him he has that player's seat (PlayerSeat: the command, the
// screens); each logic tick the station calls his parts in its order (StationTick).
//
// What he cannot decide himself he is given: the station's parts, a way to change the map's tiles, the sound and a
// way to report events (both his player's), the view's origin, whether the game is over, and what to do when he
// leaves play.

import { Stick } from './Stick.ts'
import { Geometry } from './Geometry.ts'
import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type { Body, Collider } from '../../../lib/IsometricWorld.ts'
import type IsometricWorld from '../../../lib/IsometricWorld.ts'
import type { Emit, LiftStop, MapPoint, MoveScript, OfficersData, StationSound, StickInput, ViewOrigin } from './types.ts'
import type { LiftArrival, LiftOfficer, LiftPlace, Lifts } from './Lifts.ts'
import type { Doors } from './Doors.ts'
import type { Outside } from './Outside.ts'
import type { Battlepod } from './Battlepod.ts'
import type { Droids } from './Droids.ts'
import type { Aliens } from './Aliens.ts'
import type { Officers } from './Officers.ts'
import type { PlayerOfficer, OfficerTarget } from './PlayerOfficer.ts'
import type { Mover } from './Mover.ts'
import type { MapTiles } from './MapTiles.ts'
import type { PlayerSeat } from './PlayerSeat.ts'

const PROJECTION = Geometry.projection
// What he is given (not his state)
const PARTS = ['k', 'body', 'mover', 'player', 'world', 'lifts', 'hatches', 'outside', 'battlepod', 'droids', 'aliens', 'officers', 'data',
  'podColliders', 'liftStops', 'tiles', 'sound', 'emit', 'viewOrigin', 'isOver', 'onLeft', 'seat'] as const

/** What he is given, by name (not his state). */
type Part = typeof PARTS[number]

/** His body in the world: an officer's (`player`), with his number and his movement scripts. */
export interface OfficerBody extends Body {
  player: true
  officer: number
  mover?: Mover
}

/** What an officer is given: the station's parts and the ways to reach it. */
export interface OfficerParts {
  /** His number: 0 Tweddell, 1 Hambleton, 2 Knight. */
  k: number
  body: OfficerBody
  mover: Mover
  player: PlayerOfficer
  world: IsometricWorld
  lifts: Lifts
  hatches: Doors
  outside: Outside
  battlepod: Battlepod
  droids: Droids
  aliens: Aliens
  officers: Officers
  data: OfficersData
  /** The cryo pods' rectangles. */
  podColliders: (Collider | undefined)[]
  liftStops: LiftStop[]
  tiles: MapTiles
  sound: StationSound
  emit: Emit
  viewOrigin: (officer: Officer) => ViewOrigin
  isOver: () => boolean
  onLeft: (officer: Officer, allDead: boolean) => void
}

/** Going through a hatch or a bay door: its stop, the way, and a count. */
export interface HatchPassage {
  stop: number
  phase: 'out' | 'in'
  count: number
}

/** An officer a plasmozomb has bumped into: entity 0, his number, his zone, and whether he can be held. */
export interface OfficerContact {
  id: 0
  k: number
  zone: number | undefined
  free: boolean
}

/** What an officer saves of himself: his state, his body, his movement script and his character. */
export type OfficerSnapshot = ReturnType<Officer['snapshot']>

export interface Officer extends OfficerParts {}

export class Officer {
  /** His player's seat, or null. */
  declare seat: PlayerSeat | null
  declare command: StickInput
  declare awake: boolean
  declare shown: boolean
  declare commander: number | null
  declare zone: number | undefined
  declare hatch: HatchPassage | null
  declare forcedWalk: boolean
  declare inPodRect: boolean
  declare podCount: number
  declare podLatch: boolean
  declare waitRelease: boolean
  declare doors: Record<string, boolean>
  declare opened: Record<string, boolean>
  declare lastDoors: Record<string, boolean>

  /**
   * @param parts
   * @param parts.body His body in the world; `parts.mover` his movement scripts; `parts.player` his
   *   character (PlayerOfficer)
   * @param parts.world, parts.lifts, parts.hatches, parts.outside, parts.battlepod, parts.droids,
   *   parts.aliens, parts.officers The station's parts
   * @param parts.data officers.json; `parts.podColliders` the cryo pods' rectangles; `parts.liftStops`
   *   the lift stops (lifts.json)
   * @param parts.tiles `set(col, row, tile)`: a tile of the station's map changed
   * @param parts.sound `effect(id, channel)`, `playTune(n)`, `stopTune()`
   * @param parts.emit `emit(name, data)`: his events (messages, ...)
   * @param parts.k His number: 0 Tweddell, 1 Hambleton, 2 Knight
   * @param parts.viewOrigin `viewOrigin(officer)`: his player's view's origin on the map
   * @param parts.isOver Whether the game is over
   * @param parts.onLeft `onLeft(officer, allDead)`: he has left play (dead or asleep)
   */
  constructor (parts: OfficerParts) {
    Object.assign(this, parts)
    // The command for this tick (Stick), set by the game as each tick starts
    this.command = Stick.none()
    // Awake and under control (false on the commander screen); seen in the view
    this.awake = false
    this.shown = false
    this.commander = null
    this.zone = undefined
    // Going through a hatch or a bay door: { stop, phase, count }
    this.hatch = null
    // Walking out of a lift car until the arrival command's cycle ends
    this.forcedWalk = false
    // Standing in an open cryo pod's rectangle this tick (the keys' guard)
    this.inPodRect = false
    // A cryo pod's still-counter, and the latch that lets him walk out of the pod he woke in
    this.podCount = 0
    this.podLatch = false
    // After a console, standing until the keys are let go
    this.waitRelease = false
    // The seat of the player who plays him (PlayerSeat), or null
    // The lift stops whose doors show open this tick, and last tick
    this.doors = {}
    this.opened = {}
    this.lastDoors = {}
  }

  // Wake officer k in his pod: his stats, damage and rate of fire, his colours; he stands facing -X
  // for 32 ticks, then is under control
  wake (): void {
    const o = this.officers
    const k = this.k
    o.awake[k] = true
    this.podLatch = true
    this.podCount = 0
    this.commander = k
    this.player.stats = o.saved[k].slice()
    this.player.damage = this.data.traits[k].slice(0, 3)
    this.player.fireRate = this.data.traits[k][3]
    const pod = o.pods.indexOf(k)
    o.pods[pod] = 255
    this.setPods()
    this.emit('message', { id: 46, param: pod })
    if (!this.world.bodies.includes(this.body)) this.world.addBody(this.body)
    Object.assign(this.body, { x: 1020, y: 348 + 16 * pod, z: 896, solid: true })
    this.mover.carried = false
    this.mover.force(2, 0)
    this.player.frozen = 32
    this.player.dead = false
    this.player.collapsing = false
    this.player.corpse = null
    this.shown = true
    this.awake = true
  }

  // Leave the officer under control: his stats are saved; a body not yet risen stays lying where he fell,
  // still in play though no one's, until a plasmodian reaches it and it rises; with all three dead the game is
  // over, otherwise the commander screen
  leave (): void {
    const o = this.officers
    const lying = this.player.dead && this.player.corpse !== 'risen' && this.player.corpse !== 'outside'
    o.saved[this.k] = this.player.stats.slice()
    o.awake[this.k] = false
    this.player.sleeping = 0
    if (!lying) {
      // (leaving a death in space: he is back to being nobody's; the outside ends)
      this.outside.active = false
      this.body.solid = true
      this.shown = false
      this.world.removeBody(this.body)
      this.awake = false
    }
    this.onLeft(this, !o.count)
  }

  // The pods' rectangles and tiles: open (type 28, open tiles) if empty or holding the officer under control,
  // otherwise closed (a wall, closed tiles)
  setPods (): void {
    this.data.pods.forEach((p, i) => {
      const open = this.officers.isOpen(i)
      const c = this.podColliders[i]
      if (c) {
        c.type = open ? 'type28' : 'type0'
        c.kind = open ? 28 : 0
      }
      const tiles = open ? p.open : p.closed
      tiles.forEach((t, n) => {
        const o = p.offset + 128 * n
        this.tiles.set(o % 128, Math.floor(o / 128), t)
      })
    })
  }

  // The walking command this tick's command asks for (common/Stick.ts)
  readCommand (): number {
    return Stick.walk(this.command)
  }

  // The lifts and the officer's command for this tick: the cars (first, as in the original),
  // boarding, riding and arriving, and his command from the keys (read before everything else). Boarding walks
  // him to the boarding point; riding, the car carries him; on arrival he walks out.
  // How the lifts see him this tick: his map position, and how he steers his car while riding
  liftView (): LiftOfficer {
    const screen = PROJECTION.toScreen(this.body.x, this.body.y, this.body.z)
    return { k: this.k, mapX: screen.x, mapY: screen.y, steer: this.lifts.riding(this.k) ? Stick.steer(this.command) : null }
  }

  // His command this tick, after the cars' step (the station's: Station.liftTick): put off by his car (`event`),
  // carried, boarding, walking out, waking or falling asleep, standing at a screen, or the player's command
  liftTick (event?: LiftArrival): void {
    // Outside, going through a hatch, or in the Battlepod there is no walking (the door scripts run on)
    if (this.outside.active || this.hatch || this.piloting) {
      this.opened = Object.assign({}, this.doors)
      this.doors = {}
      return
    }
    const opened = Object.assign({}, this.doors)
    this.doors = {}
    if (event && event.arrived) {
      const a = event.arrived
      this.body.x = a.x; this.body.y = a.y; this.body.z = a.z
      this.mover.carried = false
      this.mover.force(a.anim, a.command)
      // Arrival sets his zone to 0, recomputed after his next step: that step is not tested against the walls
      // of the room he is put off in (a shuttle leaves him inside one at the far end of its track)
      this.mover.freeSteps = 1
      this.forcedWalk = true
    }
    const ride = this.lifts.riderPosition(this.k)
    if (ride) {
      this.body.x = ride.x; this.body.y = ride.y; this.body.z = ride.z
      this.mover.carried = true
      if (this.mover.anim !== ride.anim) this.mover.force(ride.anim, ride.command)
      else this.mover.setCommand(ride.command)
    } else {
      const boarding = this.lifts.boardingCommand(this.body.x, this.body.y, this.k)
      if (boarding === 'board') {
        // (boarded: he rides now)
        const r = this.lifts.riderPosition(this.k) as LiftPlace
        this.mover.carried = true
        this.mover.force(r.anim, r.command)
      } else if (boarding !== null) {
        this.mover.setCommand(boarding)
      } else if (this.forcedWalk) {
        // Walking out of the car: the arrival command holds until its walking cycle ends (or a wall stops it)
        if (this.mover.blocked || (this.mover.finished && this.mover.script && this.mover.script.steps.length > 1)) this.forcedWalk = false
      } else if (this.player.frozen || this.player.sleeping) {
        // Waking (32 ticks) or falling asleep (24): standing, facing -X (states 7 and $0D)
        this.mover.setCommand(0)
        if (this.player.frozen && --this.player.frozen === 0) this.mover.setCommand(0)
        if (this.player.sleeping && --this.player.sleeping === 0) this.leave()
      } else if (this.standing() || this.waitRelease) {
        // At a console the officer stands; after it, until the keys are let go
        this.mover.setCommand(0)
        if (!this.standing() && !this.readCommand()) this.waitRelease = false
      } else {
        if (!this.player.dead) this.mover.setCommand(this.readCommand())
      }
    }
    this.opened = opened
  }

  // The officer's movement script for this tick (his own update), its events, and the lift doors' tiles
  officerMove (): void {
    const opened = this.opened || {}
    // In the Battlepod his record is put away: nothing moves him
    if (this.piloting) return
    if (this.outside.active) {
      const keys: Record<string, boolean> = { up: this.command.up, down: this.command.down, left: this.command.left, right: this.command.right }
      if (this.player.dead || this.isOver()) Object.keys(keys).forEach((k) => { keys[k] = false })
      if (this.outside.tick(keys, this.aliens.tickCount) === 'in') this.backIn()
      return
    }
    this.mover.tick()
    if (this.hatch && this.mover.ended) this.hatchEvent((this.mover.script as MoveScript).flags >> 4)
    // Dead: his collapse, lying and rising (common/PlayerOfficer.ts)
    this.player.afterMove()
    // Door tiles: open where the officer waits, closed again once he has gone
    for (const stop of new Set([...Object.keys(opened), ...Object.keys(this.doors)])) {
      const d = this.liftStops[Number(stop)].door
      const tile = this.doors[stop] ? d.open : d.closed
      this.tiles.set(d.offset % 128, Math.floor(d.offset / 128), tile)
    }
    this.lastDoors = this.doors
  }

  // The officer's parts of the tick, for stationTick
  officerFire (): void {
    // Fire (common/PlayerOfficer.ts); in the Battlepod the pod fires instead
    this.player.fire(!this.piloting && this.command.fire)
  }

  // Shots pass characters in state 5 and $4F (the shots' hit test): the dead officer only once he lies
  // ($4F), so spit still bursts on him while he collapses ($4E)
  officerTargets (): OfficerTarget[] {
    return this.outside.active || this.piloting ? [] : this.player.targets()
  }

  // The officer standing in an open pod: still for 16 ticks, he falls asleep there; 24 ticks later the
  // commander screen. Walking resets the count; a just-woken officer must walk first.
  inPod (collider: Collider): void {
    const o = this.officers
    this.inPodRect = true
    if (this.player.dead || this.player.frozen || this.player.sleeping) return
    if (this.mover.command !== 0) {
      this.podLatch = false
      this.podCount = 0
      return
    }
    if (this.podLatch) return
    if (++this.podCount === 1) this.sound.effect(0x0d, 0)
    if (this.podCount < 16) return
    this.sound.effect(1, 0)
    this.podCount = 0
    o.pods[o.podOf(collider)] = this.k
    this.player.sleeping = 24
  }

  // The officer pushes into a hatch or a Battlepod bay door: centred on it in X at once, open or not; if it is open he goes in
  // (no input, no walls, animation 8 command $81: four steps +Y from the next tick; this push itself is allowed,
  // so he steps into the rectangle first: bay 0 740 -> 756, as measured), otherwise it opens and he waits
  useHatch (c: Collider, to: MapPoint): boolean {
    if (this.hatch || this.player.dead) return false
    const stop = this.zone === undefined ? -1 : this.hatches.stopOfZone(this.zone)
    if (stop < 0) return false
    // One Battlepod: a bay is shut while another officer flies it
    if (stop < 4 && this.battlepod.active) return false
    this.body.x = to.x = ((c.x0 - 1) + (c.x1 - 1)) >> 1
    if (!this.hatches.isOpen(stop)) {
      this.hatches.open(stop)
      return false
    }
    this.hatch = { stop, phase: 'out', count: 16 }
    this.mover.ghost = true
    this.mover.force(8, 1)
    return true
  }

  // The door scripts' end events while going through a hatch: 2 out, 3 waiting to come in,
  // 4 in
  hatchEvent (event: number): void {
    // (a door script's events come only while he goes through a hatch)
    const h = this.hatch as HatchPassage
    if (event === 2) {
      this.mover.force(8, 0)
      // A Battlepod bay (stops 0-3): once its door is closed, the pod (the hatch event's bay branch)
      if (h.stop < 4) {
        if (!this.hatches.isClosed(h.stop)) {
          this.hatches.close(h.stop)
          return
        }
        this.goBattlepod(h.stop)
        return
      }
      // Close the hatch first; once closed, 16 more ticks (sound $2F each), then outside
      if (!this.hatches.isClosed(h.stop)) {
        this.hatches.close(h.stop)
        h.count = 16
        return
      }
      this.sound.effect(0x2f, 2)
      if (--h.count > 0) return
      this.goOutside(h.stop)
    } else if (event === 3) {
      // Waiting 16 ticks, then the hatch opens; once open he walks in (command $83)
      if (h.count > 0) {
        if (--h.count === 0) this.hatches.open(h.stop)
        return
      }
      if (this.hatches.isOpen(h.stop)) this.mover.force(8, 3)
    } else if (event === 4) {
      // Inside again: standing, the hum back, the hatch closes
      this.hatch = null
      this.mover.ghost = false
      this.mover.force(3, 0)
      this.sound.effect(0x16, 2)
      this.hatches.close(h.stop)
    }
  }

  goOutside (stop: number): void {
    this.hatch = null
    this.mover.ghost = false
    this.body.solid = false
    this.outside.exit(this.body, stop, this.viewOrigin(this))
    // The first step of drifting out comes in the same tick (his update drifts him once outside mode is set)
    this.outside.tick({}, this.aliens.tickCount)
  }

  // Lowered back into the airlock: the hatch sequence in (animation 8 command $82: waiting, script event 3)
  backIn (): void {
    this.body.solid = true
    this.hatch = { stop: this.outside.stop, phase: 'in', count: 16 }
    this.mover.ghost = true
    this.mover.force(8, 2)
  }

  // Into the Battlepod from bay `stop`: the officer is put away (out of the world, in no zone: $29),
  // the scroll goes far off so nothing is streamed in, and the pod screen replaces the station view
  goBattlepod (stop: number): void {
    this.hatch = null
    this.mover.ghost = false
    this.zone = 0x29
    this.world.removeBody(this.body)
    this.shown = false
    this.battlepod.enter(stop, this.k)
  }

  // Docked: the officer back where he stood, walking out through the bay door, which opens
  // (animation 8, command $82; event 3 then waits for the open door and walks him out)
  fromBattlepod (): void {
    const stop = this.battlepod.bay
    this.battlepod.dock()
    this.world.addBody(this.body)
    this.shown = true
    this.hatch = { stop, phase: 'in', count: 0 }
    this.mover.ghost = true
    this.mover.force(8, 2)
    this.hatches.open(stop)
  }

  // Whether he is within 4 in X and Y and 32 in Z of a point (the original's contact test, for a plasmozomb's
  // bump): { id: 0, k, zone, free }, or null. The station tests the droids after the officers
  contact (at: { x: number, y: number, z: number }): OfficerContact | null {
    const near = (b: { x: number, y: number, z: number }): boolean => Math.abs(b.x - at.x) <= 4 && Math.abs(b.y - at.y) <= 4 && Math.abs(b.z - at.z) <= 32
    // (a dead officer is not there to bump into: his body is walked over, and a plasmozomb rising on it would
    // otherwise turn away from it for ever)
    const present = this.awake && !this.player.dead && !this.outside.active && !this.piloting
    if (!present || !near(this.body)) return null
    // Not when dead, waking or falling asleep, in a doorway or a door sequence, or in a lift
    const free = !this.player.dead && !this.player.frozen && !this.player.sleeping && !this.lifts.inElevatorDoor && !this.hatch && !this.lifts.busy(this.k)
    return { id: 0, k: this.k, zone: this.zone, free }
  }

  // A plasmozomb's grab ends: if the officer can still be held (alive, not waking, asleep, in a lift, a
  // doorway or a door sequence, and in a zone) he is turned and stopped, the plasmozomb put on him (2 to his -X),
  // and he takes his damage once. Returns whether it holds him.
  grab (r: { body: MapPoint }): boolean {
    if (!this.awake || this.player.corpse || this.player.dead || this.player.frozen || this.player.sleeping) return false
    if (this.lifts.inElevatorDoor || this.hatch || this.lifts.busy(this.k) || (this.zone ?? 0) > 33) return false
    this.mover.force((this.mover.anim + 1) & 3, 0)
    r.body.x = this.body.x - 2
    r.body.y = this.body.y
    for (let i = 0; i < 3; i++) {
      this.player.stats[i] -= this.player.damage[i]
      if (this.player.stats[i] >= 0) continue
      this.player.stats[i] = 0
      if (i === 0) this.player.die()
      break
    }
    return true
  }

  /** Whether he flies the Battlepod (there is one, for every bay). */
  get piloting (): boolean {
    return this.battlepod.active && this.battlepod.pilot === this.k
  }

  // Whether his player's screen keeps him standing (a console, the factory desk, a terminal)
  standing (): boolean {
    return !!(this.seat && this.seat.screen.standing())
  }

  // His zone after the tick: outside, the outside's (39 or 40); otherwise the region his body is in (kept outside
  // every region)
  updateZone (): void {
    if (this.outside.active) {
      this.zone = this.outside.zone
      return
    }
    const region = this.world.regionAt(this.body.x, this.body.y, this.body.z)
    // (the station's regions are its zones, each with its number)
    if (region) this.zone = region.id as number
  }

  /** The officer's state as plain data: his body, his movement script, his character, and what moves him. */
  snapshot (): Copied<Officer, Part | 'piloting'> & { body: Copied<OfficerBody, 'mover'>, mover: ReturnType<Mover['snapshot']>, player: ReturnType<PlayerOfficer['snapshot']> } {
    // (`piloting` is a getter, not an own field: named so the snapshot's type leaves it out)
    const s = Snapshot.copy<Officer, Part | 'piloting'>(this, [...PARTS, 'piloting'])
    return Object.assign(s, { body: Snapshot.copy<OfficerBody, 'mover'>(this.body, ['mover']), mover: this.mover.snapshot(), player: this.player.snapshot() })
  }

  restore (s: OfficerSnapshot): void {
    Object.assign(this, Snapshot.copy(s, ['body', 'mover', 'player']))
    for (const k of Object.keys(this.body)) if (k !== 'mover' && !(k in s.body)) delete this.body[k]
    Object.assign(this.body, Snapshot.clone(s.body))
    this.mover.restore(s.mover)
    this.player.restore(s.player)
  }
}
