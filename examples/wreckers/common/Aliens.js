// The plasmodians, as the original runs them (notes/aliens.md): waves of spores from space, spores landing on the
// hull and eating through it, aliens wandering the station, growing into the big form near the officer and
// spitting at him, swarming to the station's systems and wearing them down, and the self-destruct they set off.
//
// Like the original there are two lists. Every alien is an entity (ids 15 to 255, as in the original's entity
// table) with a state, zone and position; the few near the view also have a character record (up to 8, the
// original's records 11 to 18), which runs movement scripts every tick and the on-screen AI. Entities away from
// the view are updated six a tick in rotation, so each about once every 41 ticks, by coarser rules.

import { Mover } from './Mover.js'
import { Random } from './Random.js'
import { Snapshot } from './Snapshot.js'
import { StreamArea } from './StreamArea.js'
import { AlienWaves } from './AlienWaves.js'
import { StationSystems } from './StationSystems.js'

// States, the low 4 bits of the original's state byte
const FALLING = 0
const HULL = 1
const WANDERING = 2
const MIGRATING = 3
const HUNTING = 4
const DYING = 5
const FREE = 0xff
// What a shot takes from a plasmozomb's 255: 24 shots kill it
const ZOMBIE_DAMAGE = 11

const UPPER_FLOOR = 896

export class Aliens {
  /** The deck's floor where a spore drops through: the upper deck (zones 0-16) at 896, the lower at 0. */
  static floorOf (zone) {
    return zone <= 16 ? 896 : 0
  }

  /**
   * @param {object} data The exported aliens.json
   * @param {IsometricWorld} world
   * @param {object} game What the aliens need from the game: `officer()` ({ x, y, z, zone, alive, exposed, anim }),
   *   `view()` (the view's top left on the map, in pixels), `project(x, y, z)` (map pixels), `shots` (Shots),
   *   `emit(name, data)` for 'message' ({ id, param }) and 'sound'
   * @param {object} options `unlimited`: records for every alien in a view (the station's), not the original's eight
   */
  constructor (data, world, game, options = {}) {
    this.unlimited = !!options.unlimited
    this.data = data
    this.world = world
    this.game = game
    this.random = new Random()
    this.scripts = { table: data.table, scripts: data.scripts }
    // The plasmozombs, dead officers risen (ids 11 to 13): their own scripts, frames from 34 of the alien set
    this.zombieScripts = { table: data.table, scripts: data.zombie }
    this.entities = []
    for (let id = 0; id < 256; id++) this.entities.push(id < 11 ? null : { id, state: FREE, zone: 0, x: 0, y: 0, z: 0, e: 0, f: 0, record: null })
    this.records = new Array(8).fill(null)
    // Each record slot's last animation: a new character there starts facing as it did
    this.slotAnim = new Array(8).fill(0)
    this.cooldown = new Array(32).fill(0)
    this.cursor = 0
    this.tickCount = 0
    // The waves of spores (src/AlienWaves.js) and the station's systems as the aliens wear them (src/StationSystems.js)
    this.attack = new AlienWaves(this)
    this.systems = new StationSystems(this)
  }

  // The waves' state and the systems', read and set here as before they were split out
  get side () { return this.attack.side }
  set side (v) { this.attack.side = v }
  get lull () { return this.attack.lull }
  set lull (v) { this.attack.lull = v }
  get count () { return this.attack.count }
  set count (v) { this.attack.count = v }
  get arrivals () { return this.attack.arrivals }
  set arrivals (v) { this.attack.arrivals = v }
  get wave () { return this.attack.wave }
  set wave (v) { this.attack.wave = v }
  get spores () { return this.attack.spores }
  set spores (v) { this.attack.spores = v }
  get promoted () { return this.attack.promoted }
  set promoted (v) { this.attack.promoted = v }
  get counts () { return this.systems.counts }
  set counts (v) { this.systems.counts = v }
  get levels () { return this.systems.levels }
  set levels (v) { this.systems.levels = v }
  get destruct () { return this.systems.destruct }
  set destruct (v) { this.systems.destruct = v }

  /** The waves' tick (src/AlienWaves.js). */
  waves () { this.attack.tick() }

  /** The zone counts (src/StationSystems.js). */
  countZones () { this.systems.count() }

  /** The systems worn or recovering (src/StationSystems.js). */
  wearSystems () { this.systems.wear() }

  /** The self-destruct's clock (src/StationSystems.js): true when it has run out. */
  clock (dt) { return this.systems.clock(dt) }

  /** The entities that are aliens and alive. */
  get alive () {
    return this.entities.filter((e) => e && e.id >= 15 && e.state !== FREE)
  }

  /**
   * One logic tick on its own, in the original's order. The game runs the phases itself, interleaved with the
   * droids' and the officer's as the original's main loop does: waves, streaming (records released, then
   * taken), off screen, on-screen AI (the state routines, run at the end of the character update), movement,
   * shots and cooldowns, then the station's rules (the zone counts, then the system levels).
   */
  tick () {
    this.beginTick()
    this.waves()
    this.releaseFar()
    this.takeNear()
    this.offScreenPhase()
    this.aiPhase()
    this.movePhase()
    this.coolDown()
    this.stationPhase()
  }

  beginTick () {
    this.tickCount++
  }

  offScreenPhase () {
    for (let i = 0; i < 6; i++) this.offScreen()
  }

  aiPhase () {
    for (let i = 0; i < this.records.length; i++) if (this.records[i]) this.onScreen(this.records[i])
  }

  movePhase () {
    for (let i = 0; i < this.records.length; i++) if (this.records[i]) this.move(this.records[i])
  }

  coolDown () {
    for (let i = 0; i < this.cooldown.length; i++) if (this.cooldown[i] > 0) this.cooldown[i]--
  }

  // The zone counts, then every 8 ticks the system levels
  stationPhase () {
    this.countZones()
    if ((this.tickCount & 7) === 0) this.wearSystems()
  }

  message (id, param) {
    this.game.emit('message', { id, param })
  }

  // ---- Waves and spores

  /** Put an alien entity at a point, falling, as a spore landing there would (for tests and tools). */
  spawn (x, y, z, e = 0xec, f = 0) {
    const ent = this.entities.find((a) => a && a.id >= 15 && a.state === FREE)
    if (!ent) return null
    Object.assign(ent, { state: FALLING, zone: 0, x, y, z, e, f, record: null })
    this.rezone(ent)
    this.remap(ent)
    return ent
  }

  // The stored map position
  remap (e) {
    const p = this.game.project(e.x, e.y, e.z)
    e.mapX = p.x
    e.mapY = p.y
  }

  rezone (e) {
    const region = this.world.regionAt(e.x, e.y, e.z)
    if (region && region.id !== undefined) e.zone = region.id
  }

  // ---- Streaming between entities and records

  // Records whose characters are beyond every player's view (src/StreamArea.js: the original's x - 96 .. x + 352 and
  // y - 96 .. y + 240 of a view's origin, or the player's window and 96 round it) go back to their entities
  releaseFar () {
    const views = this.game.views ? this.game.views(false) : [this.game.view()]
    for (let i = 0; i < this.records.length; i++) {
      const r = this.records[i]
      if (!r) continue
      const p = this.game.project(r.body.x, r.body.y, r.body.z)
      if (!views.some((view) => StreamArea.keeps(view, p))) this.release(i)
    }
  }

  // A free record slot: the first empty one, or (unlimited) a new one; -1 with none
  freeSlot () {
    const slot = this.records.indexOf(null)
    if (slot >= 0 || !this.unlimited) return slot
    this.records.push(null)
    this.slotAnim.push(0)
    return this.records.length - 1
  }

  // Entities within the view +-$40 take a free record. It tests the entity's stored map position (+A,
  // +C), which only an off-screen update or a release refreshes: a spore just landed keeps the old one
  takeNear () {
    const views = this.game.views ? this.game.views(true) : (this.game.streaming && !this.game.streaming() ? [] : [this.game.view()])
    if (!views.length) return
    for (const e of this.entities) {
      if (!e || e.state === FREE || e.record || e.mapX === undefined) continue
      const p = { x: e.mapX, y: e.mapY }
      // Taken within a streaming view (src/StreamArea.js: the original's x - 64 .. x + 320 and y - 64 .. y + 208 of
      // its origin, the upper ends excluded, or the player's window and 64 round it)
      if (!views.some((view) => StreamArea.takes(view, p))) continue
      const slot = this.freeSlot()
      if (slot < 0) return
      this.take(slot, e)
    }
  }

  // A record for an entity: refused if its place is inside a rectangle that stops it; it
  // stands (command 0, given with $80) facing as the slot's last character did (+8 & 3, left over)
  // (A plasmozomb rising and the aliens it bursts into are put into records directly, `direct`: no test.)
  take (slot, e, direct = false) {
    // No alien is an obstacle: the original tests a moving character only against the officer's and droids' records
    // (records 0-10); a plasmozomb's own contacts are its bump and grab (bump(), below)
    const body = this.world.addBody({ x: e.x, y: e.y, z: e.z, size: [8, 8, 16], alien: true, solid: false })
    if (!direct && !this.world.move(body, 0, 0, 0).moved) {
      this.world.removeBody(body)
      return false
    }
    const mover = new Mover(e.id <= 13 ? this.zombieScripts : this.scripts, this.world, body)
    mover.anim = this.slotAnim[slot] & 3
    mover.frame = 0
    const r = { slot, entity: e, state: e.state, counter: e.e, dir: e.f, delay: 0, axis: false, mover, body }
    body.mover = mover
    e.record = r
    this.records[slot] = r
    this.restart(r, 0)
    return true
  }

  release (slot) {
    const r = this.records[slot]
    const e = r.entity
    e.x = r.body.x; e.y = r.body.y; e.z = r.body.z
    this.remap(e)
    e.e = r.counter & 0xff; e.f = r.dir
    e.state = r.state
    e.record = null
    this.rezone(e)
    this.world.removeBody(r.body)
    this.slotAnim[slot] = r.mover.anim
    this.records[slot] = null
  }

  /** Remove an alien at once: shot, splatted or sucked up. */
  kill (e) {
    if (e.record) {
      this.slotAnim[e.record.slot] = e.record.mover.anim
      this.world.removeBody(e.record.body)
      this.records[e.record.slot] = null
      e.record = null
    }
    e.state = FREE
  }

  // ---- On screen (the on-screen AI and its table of state routines)

  // A command written plainly (without bit 7, $80) does not interrupt the running script: the new one starts
  // when it ends (the script runner starts a new script at once only for a command with bit 7 set). restart() is the $80 form.
  setCommand (r, c) {
    r.mover.command = c
  }

  restart (r, c) {
    r.mover.command = c
    r.mover.changed = true
  }

  onScreen (r) {
    const e = r.entity
    e.state = r.state
    this.rezone(Object.assign(e, { x: r.body.x, y: r.body.y, z: r.body.z }))
    if (this.spit(r)) return
    if (r.delay > 0) {
      r.delay--
      return
    }
    switch (r.state) {
      case FALLING: return this.falling(r)
      case HULL: return this.onHull(r)
      case WANDERING:
      case MIGRATING: return this.wander(r)
      case HUNTING: return this.hunt(r)
      case DYING:
        r.mover.anim = 8
        return this.setCommand(r, 0x0e)
      case 6: return this.drawn(r)
    }
  }

  // Drawn to a working cleaner in its zone, 4 units a tick in X and Y (no script, no walls); on reaching
  // it the alien is sucked up (script $1F, sound $18) and removed for 25 points, at a cost to the cleaner
  drawn (r) {
    const cleaner = this.game.cleanerIn ? this.game.cleanerIn(r.entity.zone) : null
    if (!cleaner) {
      r.state = WANDERING
      return
    }
    const t = cleaner.record.body
    let moving = false
    for (const k of ['x', 'y']) {
      const d = t[k] - r.body[k]
      if (Math.abs(d) > 4) {
        r.body[k] += Math.sign(d) * 4
        moving = true
      } else r.body[k] = t[k]
    }
    if (moving) return
    this.game.emit('sound', 0x18)
    this.game.cleanerAte(cleaner)
    this.kill(r.entity)
  }

  // The spore comes down 4 a tick to its height on the hull, then holds on
  falling (r) {
    const was = r.mover.anim
    r.mover.anim = 8
    if (((r.body.z >> 2) & 0xff) > r.counter) {
      r.body.z -= 4
      if (was !== 8) this.restart(r, 0)
      else this.setCommand(r, 0)
      return
    }
    r.body.z = r.counter * 4
    r.state = HULL
    this.setCommand(r, r.dir + 1)
    r.counter = 255
    this.game.emit('sound', 0x13)
  }

  // It wobbles on the hull, eating through, for 255 counts at one every other tick, then sprouts
  onHull (r) {
    const was = r.mover.anim
    r.mover.anim = 8
    if (r.counter > 0) {
      if (was !== 8) this.restart(r, r.dir + 1)
      else this.setCommand(r, r.dir + 1)
      if (this.tickCount & 1) return
      if (--r.counter) return
    }
    this.setCommand(r, 4)
  }

  // Wandering, in the big form while the officer is within 56 in X and Y, changing direction now and
  // then or after spitting
  wander (r) {
    const m = r.mover
    // An officer lies dead in this zone: the aliens shrink and gather round the body
    const corpse = r.entity.id > 13 && this.game.corpse && this.game.corpse(r.entity.zone)
    if (corpse && corpse.zone === r.entity.zone) {
      m.anim &= 3
      r.body.z &= 0x380
      const x = corpse.x + (this.random.next() & 7)
      const y = corpse.y + (this.random.next() & 15)
      const c = this.towards(r, x, y, 1)
      if (c !== (m.command & 0x7f)) this.restart(r, c)
      return
    }
    if (r.entity.id > 13) {
      m.anim &= 7
      const o = this.game.officer(r.body)
      const near = o.alive && Math.abs(o.x - r.body.x) <= 0x38 && Math.abs(o.y - r.body.y) <= 0x38
      const big = (m.anim & 4) !== 0
      if (near) m.anim |= 4
      else m.anim &= ~4
      if (near !== big) m.changed = true
    }
    const c = m.command & 0x7f
    if (c >= 5 || (this.random.next() & 15) === 0) this.restart(r, (this.random.next() & 3) + 1)
  }

  // Hunting, walking at the officer (until within 4); there, the command is left as it is, so a grab
  // goes on cycling. With the officer not to be had (dead, waking, asleep, in a lift, a doorway, a door sequence
  // or no zone), at the first droid on screen (records 1-10) instead, and with none, wandering
  hunt (r) {
    const o = this.game.officer(r.body)
    let target = o.alive && o.exposed ? o : null
    if (!target && this.game.droids) {
      const d = this.game.droids().find((x) => x)
      if (d) target = d
    }
    if (!target) return this.wander(r)
    const c = this.towards(r, target.x, target.y, 4)
    if (c && c !== (r.mover.command & 0x7f)) this.restart(r, c)
  }

  // The command that steps towards (x, y), keeping to one axis until within `near` of it
  towards (r, x, y, near) {
    const alongX = () => {
      const d = x - r.body.x
      return Math.abs(d) > near ? (d >= 0 ? 1 : 3) : 0
    }
    const alongY = () => {
      const d = y - r.body.y
      return Math.abs(d) > near ? (d >= 0 ? 2 : 4) : 0
    }
    if (!r.axis) {
      const c = alongX()
      if (c) return c
      r.axis = true
      return alongY()
    }
    const c = alongY()
    if (c) return c
    r.axis = false
    return alongX()
  }

  // In the big form and cooled down, look along the facing and to both sides for the officer; turn to
  // face him, or spit if already facing. Returns whether it took over the alien's turn.
  spit (r) {
    if (r.state !== WANDERING && r.state !== MIGRATING) return false
    if (!(r.mover.anim & 4)) return false
    if (this.cooldown[(r.entity.id & 15) + 11]) return false
    // Its targets: the officer, inside and not busy, and the droids on screen (records 0-7)
    const officers = this.game.officers ? this.game.officers() : [this.game.officer()]
    const targets = (this.game.droids ? this.game.droids() : []).slice()
    for (const o of officers.slice().reverse()) if (o.alive && o.exposed && o.anim !== 8) targets.unshift(o)
    if (!targets.length) return false
    const facing = r.mover.anim & 3
    // The three looks of each facing: ahead, then the sides
    for (const look of [[0, 1, 3], [1, 2, 0], [2, 3, 1], [3, 0, 2]][facing]) {
      if (!targets.some((t) => this.sees(r, look, t))) continue
      const c = look === facing ? 5 : look + 1
      if (c !== (r.mover.command & 0x7f)) this.restart(r, c)
      return true
    }
    return false
  }

  // A character within 4 of the line (officers and droids) ahead in that direction
  sees (r, look, o) {
    const x = r.body.x
    const y = r.body.y
    switch (look) {
      case 0: return Math.abs(o.y - y) <= 4 && o.x > x
      case 1: return Math.abs(o.x - x) <= 4 && o.y > y
      case 2: return Math.abs(o.y - y) <= 4 && o.x < x
      case 3: return Math.abs(o.x - x) <= 4 && o.y < y
    }
  }

  // The record's movement script for this tick, with its events and walls
  move (r) {
    const m = r.mover
    m.tick()
    // A plasmozomb's step against the officer and the droids, unless it is holding someone
    if (r.entity.id >= 11 && r.entity.id <= 14 && !r.held && m.tried) this.bump(r, m.tried)
    // The zone follows each step (zones 0-33 only)
    if (r.entity.zone <= 33) this.rezone(Object.assign(r.entity, { x: r.body.x, y: r.body.y, z: r.body.z }))
    // A wall turns an alien to the previous direction and holds its AI for 8 ticks
    if (m.blocked && r.entity.id > 11) {
      this.restart(r, ((m.command - 1) & 3) || 4)
      r.delay = 8
    } else if (m.blocked) {
      // Ids up to 11 (the first plasmozomb; officers and droids too): turn back while stunned, otherwise try
      // the other axis first when walking at something
      if (r.delay > 6) this.restart(r, (((m.command - 1) ^ 2) & 3) + 1)
      else r.axis = !r.axis
    }
    // Spitting scripts fire at every step (event 1)
    if (m.canFire && !this.cooldown[(r.entity.id & 15) + 11]) {
      if (this.game.shots.fire(r.body.x, r.body.y, r.body.z, m.facing, 3)) {
        this.cooldown[(r.entity.id & 15) + 11] = 5
        this.game.emit('sound', 0x18)
      }
    }
    if (!m.ended) return
    const event = m.script.flags >> 4
    if (event === 5) {
      // Through the hull and down to the deck, a small crawler
      r.body.z = Aliens.floorOf(r.entity.zone)
      m.anim = 0
      this.restart(r, (this.random.next() & 3) + 1)
      r.state = WANDERING
      r.entity.state = WANDERING
      this.game.emit('sound', 0x15)
    } else if (event === 12) {
      // A plasmozomb's heavy tread: a thud and the screen shakes
      this.game.emit('sound', 0x2b)
      this.game.emit('shake', 3)
    } else if (event === 10) {
      this.grabEnd(r)
    } else if (event === 7) {
      // Collisions on again
      r.held = false
    } else if (event === 6) {
      // The splat is over
      this.kill(r.entity)
    }
  }

  // The contact test for a plasmozomb: the first of the officer and the droids (records 0-10) within 4 in X and Y and 32 in
  // Z of where its step went. The officer, in its zone and free to be taken: a growl (sound $80), and the grab
  // (command 5; no AI for 7 ticks); otherwise it turns away as from a wall. A droid: held (no AI for 7 ticks,
  // stopped) and hurt by its model's damage unless it is already exploding, and the plasmozomb on it (2 to its -X),
  // grabbing.
  bump (r, at) {
    const hit = this.game.contact ? this.game.contact(at) : null
    if (!hit) return
    r.target = hit.id
    // Which officer it bumped (there may be three)
    if (hit.k !== undefined) r.officer = hit.k
    const m = r.mover
    if (hit.id === 0) {
      if (hit.zone !== r.entity.zone || !hit.free) {
        // Turn away (no AI for 10 ticks)
        if (m.anim !== 8) this.restart(r, ((m.anim - 3) & 3) + 1)
        r.delay = 10
        return
      }
      this.game.emit('sound', { id: 0x80, channel: 3 })
    } else {
      if (!hit.exploding) hit.hold()
      r.body.x = hit.x - 2
      r.body.y = hit.y
    }
    r.delay = 7
    if (m.command !== 5) this.restart(r, 5)
  }

  // Event 10 at the end of the grab: the officer, if he can still be held, is turned, stopped and hurt
  // (his class's damage, once a grab), the plasmozomb on him, and it stops colliding until its event 7
  grabEnd (r) {
    if (r.target !== 0 || !this.game.grab) {
      r.held = false
      return
    }
    r.held = this.game.grab(r)
  }

  /** A shot hit an alien's record: it dies at once, for 25 points. */
  shot (r) {
    if (r.entity.record !== r) return
    if (r.entity.id <= 13) return this.shotZombie(r)
    this.kill(r.entity)
    this.game.emit('sound', 5)
  }

  // A plasmozomb is stunned by a hit (10 ticks) and hurt by every one: 11 a shot from 255, so the 24th kills it
  // (the original hurt it, 32 a shot, only once a lull found no aliens left). When it runs out it bursts into eight
  // aliens, for 950 points.
  shotZombie (r) {
    this.game.emit('sound', 0x15)
    r.delay = 10
    this.restart(r, 0)
    r.entity.health -= ZOMBIE_DAMAGE
    if (r.entity.health >= 0) return
    const { x, y, z } = r.body
    const zone = r.entity.zone
    this.kill(r.entity)
    for (let k = 0; k < 8; k++) {
      const e = this.entities[16 + k]
      if (e.record) this.kill(e)
      // Into records 0-7, whose aliens are lost (the original); unlimited, into free records
      const slot = this.unlimited ? this.freeSlot() : k
      if (this.records[slot]) this.kill(this.records[slot].entity)
      Object.assign(e, { state: WANDERING, zone, x, y, z, e: 0xff, f: 0 })
      this.take(slot, e, true)
      const n = this.records[slot]
      n.mover.anim = 4 | (k & 3)
      this.restart(n, 1 + (k & 3))
      n.mover.frame = 19
    }
    this.game.emit('sound', 7)
  }

  /** Where officer k's plasmozomb is ({ x, y, z }, on screen or off), or null while he has none. */
  zombieOf (k) {
    const e = this.entities[11 + k]
    if (!e || e.state === FREE) return null
    return e.record ? e.record.body : { x: e.x, y: e.y, z: e.z }
  }

  /**
   * A plasmodian reaching an officer's body lying in a zone: one in a record within 8 in X and 16 in Y of it (the
   * aliens there gather round it), or with none on screen one wandering that zone off screen. It is used up
   * (the plasmozomb takes its place). Returns whether there was one.
   */
  infest (zone, x, y) {
    const r = this.records.find((r) => r && r.entity.id > 14 && r.state !== DYING && r.entity.zone === zone &&
      Math.abs(r.body.x - x) <= 8 && Math.abs(r.body.y - y) <= 16)
    const e = r ? r.entity : this.entities.find((e) => e && e.id > 14 && !e.record && e.state === WANDERING && e.zone === zone)
    if (!e) return false
    this.kill(e)
    return true
  }

  /**
   * A dead officer rises as a plasmozomb: entity 11 + his number, hunting, in a record of its own (or
   * one taken from a plain alien, which is lost), starting with the corpse rising (script $10).
   */
  raise (officer, x, y, z) {
    const e = this.entities[11 + officer]
    if (e.state !== FREE) return null
    // The first record, in order, that is free or holds a plain alien (whose entity is lost); unlimited, a free one
    const slot = this.unlimited ? this.freeSlot() : this.records.findIndex((r) => !r || r.entity.id > 14)
    if (slot < 0) return null
    if (this.records[slot]) this.kill(this.records[slot].entity)
    Object.assign(e, { state: HUNTING, zone: 0, x, y, z, e: 0xff, f: 0xff, health: 255 })
    this.rezone(e)
    this.take(slot, e, true)
    const r = this.records[slot]
    r.mover.anim = 8
    this.restart(r, 0)
    r.delay = 7
    return e
  }

  /** The characters a shot can hit: the aliens' records, with their sprite heights. */
  targets () {
    return this.records.filter((r) => r && r.state !== DYING).map((r) => ({
      id: r.entity.id,
      x: r.body.x,
      y: r.body.y,
      z: r.body.z,
      height: this.data.heights[r.mover.frame & 0x7f] || 0,
      hit: () => this.shot(r)
    }))
  }

  // ---- Off screen (the off-screen update and its table of state routines), six entities a tick

  offScreen () {
    this.cursor = (this.cursor + 1) % 245
    const e = this.entities[11 + this.cursor]
    if (!e || e.state === FREE || e.record) return
    switch (e.state) {
      case FALLING: {
        // 32 a step down to the hull
        const to = e.e * 4
        if (e.z > to && e.z - 32 > to) e.z -= 32
        else {
          e.z = to
          e.state = HULL
          e.e = 15
        }
        break
      }
      case HULL:
        // 15 steps eating through, then down onto the deck
        if (e.e && --e.e) break
        e.z = e.zone < 17 ? UPPER_FLOOR : 0
        e.state = WANDERING
        e.e = 0xff
        e.f = this.random.next() & 3
        break
      case WANDERING:
        e.e = 0xff
        this.patrol(e)
        break
      case MIGRATING:
        if (this.travel(e)) e.state = WANDERING
        break
      case HUNTING:
        this.hunted(e)
        break
      case 6:
        e.state = WANDERING
        break
    }
    // Too many aliens in a room, and they swarm to the system of their part of the station
    if (e.state === WANDERING && this.counts[e.zone] > 8) {
      const target = e.zone < 8 ? 4 : e.zone < 17 ? 9 : e.zone < 25 ? 21 : 26
      if (target !== e.zone) {
        e.state = MIGRATING
        e.e = target
        e.f = e.zone
      }
    }
    this.rezone(e)
    this.remap(e)
  }

  // Round the room's four patrol points
  patrol (e) {
    const p = this.data.patrol[e.zone]
    if (!p) return
    if (!this.stepTo(e, p[e.f & 3][0], p[e.f & 3][1])) e.f = (e.f + 1) & 3
  }

  // Hunting the officer through the zones, or wandering when he is on the other deck
  hunted (e) {
    const o = this.game.officer(e)
    const upper = (z) => z <= 16
    if (o.zone === e.zone || o.zone > 33 || upper(o.zone) !== upper(e.zone)) {
      e.e = 0xff
      return this.patrol(e)
    }
    if (e.e !== o.zone) {
      e.e = o.zone
      e.f = e.zone
    }
    if (this.travel(e)) {
      e.state = HUNTING
      this.stepTo(e, o.x, o.y)
    }
  }

  // Towards zone e.e through the zone graph, a door point at a time. Returns true on arrival.
  travel (e) {
    if (e.e === e.zone) {
      e.f = 0
      return true
    }
    if (e.f & 0x80) {
      const next = this.nextZone(e.zone, e.e)
      if (next < 0 || next >= 34) return false
      e.f = next
    }
    const [x, y] = this.data.doors[e.f]
    if (this.stepTo(e, x, y)) return false
    if (e.f === e.e) {
      e.zone = e.f
      e.f = 0
      return true
    }
    e.zone = e.f
    e.f = 0xff
    return false
  }

  // The neighbour of zone `from`, in the deck's list of zone sequences, nearest along it to `to`. On the
  // same deck zone 34, the elevator, is stepped over; when `to` is on the other deck the target is the elevator
  // itself (34) and it is not stepped over, so the zones next to it (4, 8, 9; 21, 25, 26) give 34.
  nextZone (from, to) {
    const list = [-1, ...this.data.graph[from >= 17 ? 'lower' : 'upper'], -1]
    const cross = (from >= 17) !== (to >= 17)
    if (cross) to = 34
    let best = 0x7f
    let zone = -1
    for (let i = 1; list[i] >= 0; i++) {
      if (list[i] !== from) continue
      // Back along the list
      let a = i - 1
      let d = list[a]
      if (d === 34 && !cross) d = list[--a]
      for (let n = 1; ; n++) {
        if (list[a] === to) {
          if (n <= best) { best = n; zone = d }
          break
        }
        if (list[a] < 0) break
        a--
      }
      // And on
      a = i + 1
      d = list[a]
      if (d === 34 && !cross) d = list[++a]
      for (let n = 1; ; n++) {
        if (list[a] < 0) break
        if (list[a++] === to) {
          if (n <= best) { best = n; zone = d }
          break
        }
      }
    }
    return zone
  }

  // 16 a step towards (x, y), the X axis first when the target is ahead in X. Returns true while still
  // on the way.
  stepTo (e, x, y) {
    const stepX = () => {
      const d = x - e.x
      if (Math.abs(d) > 16) { e.x += Math.sign(d) * 16; return true }
      e.x = x
      return false
    }
    const stepY = () => {
      const d = y - e.y
      if (Math.abs(d) > 16) { e.y += Math.sign(d) * 16; return true }
      e.y = y
      return false
    }
    if (x > e.x) return stepX() || stepY()
    return stepY() || stepX()
  }

  // ---- The station

  /**
   * The aliens' state as plain data: the wave clock, the spores, every entity, and the records near the view (an
   * entity by its id, a record's movement script and body), the zone counts, the systems and the self-destruct.
   */
  snapshot () {
    const s = Snapshot.copy(this, ['data', 'world', 'game', 'random', 'scripts', 'zombieScripts', 'entities', 'records', 'attack', 'systems'])
    Object.assign(s, this.attack.snapshot(), this.systems.snapshot())
    s.random = this.random.snapshot()
    s.entities = this.entities.map((e) => e && Snapshot.copy(e, ['record']))
    s.records = this.records.map((r) => r && Object.assign(Snapshot.copy(r, ['entity', 'mover', 'body']), {
      entity: r.entity.id,
      mover: r.mover.snapshot(),
      body: Snapshot.copy(r.body, ['mover', 'owner'])
    }))
    return s
  }

  /** Puts the aliens back as a snapshot says. The records' bodies are made here; the station puts them in its world. */
  restore (s) {
    const waves = ['side', 'lull', 'count', 'arrivals', 'wave', 'spores', 'promoted']
    const systems = ['counts', 'levels', 'destruct']
    Object.assign(this, Snapshot.copy(s, ['random', 'entities', 'records', ...waves, ...systems]))
    this.attack.restore(s)
    this.systems.restore(s)
    this.random.restore(s.random)
    this.entities = s.entities.map((e) => e && Object.assign(Snapshot.clone(e), { record: null }))
    this.records = s.records.map((r) => {
      if (!r) return null
      const e = this.entities[r.entity]
      const body = Snapshot.clone(r.body)
      const mover = new Mover(e.id <= 13 ? this.zombieScripts : this.scripts, this.world, body)
      mover.restore(r.mover)
      body.mover = mover
      const record = Object.assign(Snapshot.copy(r, ['entity', 'mover', 'body']), { entity: e, mover, body })
      e.record = record
      return record
    })
  }
}
