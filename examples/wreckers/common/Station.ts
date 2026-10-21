// A station: one place of the game (a Place), with everything that runs in it, ticked in the original's
// order (StationTick): its world of zones and typed rectangles, the lifts, the shots, the aliens, the droids, the
// bulbs, the factory, the officers' pods and records, the bay and airlock doors, the Battlepod, and its crew: the
// three officers (Officer), each played by one player or asleep. Each player has a seat (PlayerSeat): the officer
// they play, their command, their screens. With one player this is the original's game, tick for tick.
//
// It reads no keyboard, draws nothing and plays nothing: each tick it is given the players' commands, and what a
// player must see or hear goes out as events (its `events`, returned by each tick and each action), each for
// everyone or for one player (`to: { player }`):
//   message { id, param } | { text }     a status line message
//   sound { id, channel[, rate] }        an effect (the droid's voice with its pitch)
//   tune n, stop tune, silence           the music; every channel silenced
//   noise                                the vacant slot's noise (unless it plays already)
//   shake n                              a plasmozomb's tread shakes the view
//   terminal, letter { officer, rank }, factory desk    a screen opened for a player
//   left { allDead }                     a player's officer has left play (the commander screen)
//   lost { text, bulb }                  the game is lost (a bulb exploded, or the self-destruct)
//   hatch                                (the hatch's name on the status line)

import { SeatKeys } from './SeatKeys.ts'
import { TerminalStatus } from './TerminalStatus.ts'
import { IsometricWorld } from '../../../index.ts'
import { Place } from '../../../index.ts'
import type { EventAddress, GameEvent, PlaceOptions } from '../../../index.ts'
import type { Collider } from '../../../lib/IsometricWorld.ts'
import { Geometry } from './Geometry.ts'
import { Stick } from './Stick.ts'
import { StationRules } from './StationRules.ts'
import { StationTick } from './StationTick.ts'
import { Lifts } from './Lifts.ts'
import { Shots } from './Shots.ts'
import { Mover } from './Mover.ts'
import { PlayerOfficer } from './PlayerOfficer.ts'
import { Officer } from './Officer.ts'
import { Aliens } from './Aliens.ts'
import { Droids } from './Droids.ts'
import { Bulbs } from './Bulbs.ts'
import { Factory } from './Factory.ts'
import { Officers } from './Officers.ts'
import { Doors } from './Doors.ts'
import { Outside } from './Outside.ts'
import { Battlepod } from './Battlepod.ts'
import { MapTiles } from './MapTiles.ts'
import { Speech } from './Speech.ts'
import { MapScreenState } from './MapScreenState.ts'
import { ScreenMode } from './ScreenMode.ts'
import { PlayerSeat } from './PlayerSeat.ts'
import type { PlayerSeatView } from './PlayerSeat.ts'
import type { OfficerBody } from './Officer.ts'
import type { Droid } from './Droids.ts'
import type { Speaker } from './Speech.ts'
import type { AlienRecord, DroidContact, OfficerContact } from './Aliens.ts'
import type { DrawnCharacter } from './StationTick.ts'
import type { Emit, EventData, EventName, MapPoint, MessagesData, OfficerSight, OwnEvents, ScreenEntity, ScreenState, StationAction, StationCommand, StationData, StationSound, StationView, ViewOrigin } from './types.ts'

const PROJECTION = Geometry.projection
// Where nothing is near: the view of an officer flying the Battlepod
const FAR = { x: 0x7000, y: 0x7000 }

/** Who an event is for: an officer's number (his player's), a `{ player }`, or nothing (everyone). */
export type EventTo = number | EventAddress | null | undefined

/**
 * A body of the world as a snapshot names it: an officer's by his number, an alien's by its record's slot, a
 * droid's by its id.
 */
export type BodyRef = ['officer', number] | ['alien', number] | ['droid', number] | ['other']

/** For the page only: given each event at once (optional). */
export interface StationClient {
  emit? (name: EventName, data: unknown): void
}

/**
 * The Place the station is to its game's state. Its tick, snapshot, restore, emit and act are the station's own,
 * with the station's types, so it is a Place in what it does but not in its types (see `place`).
 */
const StationPlace: new (options: PlaceOptions) => Omit<Place, 'tick' | 'snapshot' | 'restore' | 'emit' | 'act'> = Place

export class Station extends StationPlace {
  declare client: StationClient
  declare data: StationData
  /** The station's own sounds, for everyone. */
  declare sound: StationSound
  /** Whether the game is over. */
  declare over: boolean
  declare messages: MessagesData
  /** The map's tiles as the station changes them (doors, lift doors, cryo pods): a client listens to draw them. */
  declare map: MapTiles
  /** The players' seats, in player order. */
  declare seats: PlayerSeat[]
  declare lifts: Lifts
  declare rules: StationRules
  declare world: IsometricWorld
  declare bulbs: Bulbs
  declare officers: Officers
  declare shots: Shots
  declare aliens: Aliens
  declare droids: Droids
  declare seatKeys: SeatKeys
  declare terminalStatus: TerminalStatus | null
  declare factory: Factory
  declare hatches: Doors
  declare battlepod: Battlepod
  /** The cryo pods' rectangles in zone 6. */
  declare podColliders: (Collider | undefined)[]
  /** The crew: Tweddell, Hambleton and Knight. */
  declare crew: Officer[]
  declare stationTick: StationTick
  declare lastWarned?: boolean
  declare allDead?: boolean
  declare lastWoken?: number
  /** The game's number on its server, one more for each new game. */
  declare round?: number

  /**
   * @param data The station's data files by name: world, officer, shots, lifts, aliens, messages,
   *   officers, droids, outside, battlepod, screens
   * @param client For the page only: `emit(name, data)`, given each event at once (optional)
   */
  constructor (data: StationData, client: StationClient = {}) {
    super({ name: 'station' })
    this.client = client
    this.data = data
    const emit: Emit = (name, d) => this.emit(name, d)
    // The station's own sounds, for everyone
    const sound = this.soundFor(null)
    this.sound = sound
    // Whether the game is over
    this.over = false
    this.messages = data.messages
    // The map's tiles as the station changes them (doors, lift doors, cryo pods): a client listens to draw them
    this.map = new MapTiles()
    // The players' seats, in player order
    this.seats = []
    // The elevator queue against car 0 (notes/droidlift.md): the idle car follows an officer only with no droid at
    // the head or second, and droids are put off by common/Droids.ts. A stop's door shows open while an officer waits
    this.lifts = new Lifts(data.lifts, (stop, open, k) => { this.crew[k].doors[stop] = open }, {
      queueEmpty: () => this.droids.lift.empty,
      onDroidOff: (id, car, rider, mapZ) => this.droids.lift.offLift(id, car, rider, mapZ)
    })
    // The world: zones are regions (each deck's height range), the rectangles colliders with the original's rules
    this.rules = new StationRules(this, emit)
    this.world = this.rules.build(new IsometricWorld({ firstCollider: true }), data.world)
    // The bulbs; the officers' pods and records
    this.bulbs = new Bulbs({ random: { next: () => this.aliens.random.next() }, counts: () => this.aliens.counts, emit })
    this.officers = new Officers(data.officers, data.messages.words)
    // Shots: up to 32
    this.shots = new Shots(this.world, data.shots)
    const project = (x: number, y: number, z: number) => PROJECTION.toScreen(x, y, z)
    const views = (streaming: boolean) => this.views(streaming)
    // The aliens: records for every alien in a player's window; they go for the nearest officer
    this.aliens = new Aliens(data.aliens, this.world, {
      officer: (at) => this.officerNear(at),
      officers: () => this.playing().map((o) => this.describe(o)),
      views,
      view: () => this.views(false)[0] || FAR,
      project,
      shots: this.shots,
      corpse: (zone) => this.corpseIn(zone),
      contact: (at) => this.contactAt(at),
      grab: (r) => this.grab(r),
      emit,
      // The droids on screen (built after the aliens, so looked up when asked)
      droids: () => this.droids.records.filter((r) => r.droid.state !== 4).map((r) => ({ x: r.body.x, y: r.body.y })),
      cleanerIn: (zone) => this.droids.cleanerIn(zone),
      cleanerAte: (d: Droid) => this.droids.swallowed(d)
    }, { unlimited: true })
    // The droids
    this.droids = new Droids(data.droids, data.aliens.damage, this.world, this.aliens, {
      // Car 0 and the officers' calls, for the elevator queue
      lifts: () => this.lifts,
      // A droid being watched on a map or information screen, for its last words
      speaking: (id) => this.seats.some((s) => s.map.open && s.map.slot === id),
      lastWords: (d) => (this.seats.find((s) => s.map.open && s.map.slot === d.id) || this.seats[0]).speech.build(d, this.aliens.counts, 2),
      officer: (at) => this.officerNear(at),
      officers: () => this.playing().map((o) => this.describe(o)),
      views,
      view: () => this.views(false)[0] || FAR,
      project,
      shots: this.shots,
      emit
    })
    // Each player's keys and the HUD's buttons, decided here (common/SeatKeys.ts), and the data terminals' STATUS
    // line (common/TerminalStatus.ts), which the server works out and sends
    this.seatKeys = new SeatKeys(this)
    this.terminalStatus = data.terminals ? new TerminalStatus({ zones: data.terminals.terminal.zones, messages: data.messages }) : null
    // The droid factory: FIGHTER 4-6 need the rank of the officer at the desk (each player's own)
    this.factory = new Factory(data.droids, this.droids, {
      level: () => this.aliens.levels[3],
      emit
    })
    // The bay and airlock doors, and the Battlepod (one, for all four bays)
    this.hatches = new Doors(data.outside, (c, r, t) => this.map.set(c, r, t), (id, ch) => sound.effect(id, ch))
    this.battlepod = new Battlepod(data.battlepod, {
      random: this.aliens.random,
      aliens: this.aliens,
      sound: (id, channel) => this.soundFor(this.battlepod.pilot).effect(id, channel)
    })
    // The cryo pods: their rectangles in zone 6, open (type 28) or closed (a wall)
    this.podColliders = data.officers.pods.map((p) => this.world.colliders.find((c) => c.region === 'zone6' && c.x0 === p.x0 + 1 && c.y0 === p.y0 + 1))
    // The crew: Tweddell, Hambleton and Knight (common/Officer.ts), asleep in their pods until a player wakes one
    this.crew = [0, 1, 2].map((k) => this.makeOfficer(k))
    // One logic tick in the original's order (common/StationTick.ts)
    this.stationTick = new StationTick(this)
  }

  // Officer k: his body (characters stop each other within 4 in X and Y and 32 in Z, edges included), his movement,
  // his character, his own suit and spray outside; his sounds and messages are his player's
  makeOfficer (k: number): Officer {
    const data = this.data
    // (solid once the world takes him, as he wakes)
    const body = { x: 1020, y: 348 + 16 * k, z: 896, size: [5, 5, 33], player: true, officer: k } as OfficerBody
    const mover = new Mover(data.officer, this.world, body)
    body.mover = mover
    const sound = this.soundFor(k)
    const emit: Emit = (name, d) => this.emit(name, d, k)
    const player = new PlayerOfficer({
      body,
      mover,
      shots: this.shots,
      sound,
      emit,
      // The body rises as his plasmozomb only once a plasmodian has reached it (it becomes the plasmozomb)
      // (his zone is set: he is in play)
      raise: (x, y, z) => this.aliens.infest(this.crew[k].zone as number, x, y) && this.aliens.raise(k, x, y, z),
      onRisen: () => {
        const o = this.crew[k]
        o.shown = false
        this.world.removeBody(body)
        // A body his player has left is gone from play now
        if (!o.seat) o.awake = false
      },
      onDeath: () => { this.officers.alive[k] = false }
    })
    const outside = new Outside(data.outside, {
      project: (x: number, y: number, z: number) => PROJECTION.toScreen(x, y, z),
      toWorld: (sx: number, sy: number, z: number) => PROJECTION.toWorld(sx, sy, z),
      random: this.aliens.random,
      aliens: this.aliens,
      emit
    })
    return new Officer({
      k,
      body,
      mover,
      player,
      world: this.world,
      lifts: this.lifts,
      hatches: this.hatches,
      outside,
      battlepod: this.battlepod,
      droids: this.droids,
      aliens: this.aliens,
      officers: this.officers,
      data: data.officers,
      podColliders: this.podColliders,
      liftStops: data.lifts.stops,
      tiles: this.map,
      sound,
      emit,
      viewOrigin: (o) => this.viewOf(o),
      isOver: () => this.over,
      onLeft: (o, allDead) => this.left(o, allDead)
    })
  }

  // Sounds as events: for officer k's player, or (k null) for everyone
  soundFor (k: number | null | undefined): StationSound {
    return {
      effect: (id, channel) => this.emit('sound', { id, channel }, k),
      playTune: (n) => this.emit('tune', n, k),
      stopTune: () => this.emit('stop tune', undefined, k),
      silence: () => this.emit('silence', undefined, k)
    }
  }

  /** The station as its game's state holds it: a Place in what it does (its tick, snapshot and act). */
  get place (): Place {
    return this as unknown as Place
  }

  /** The generator's level: the power the bay doors and the factory need. */
  get power (): number {
    return this.aliens.levels[0]
  }

  // ---- Players and their officers ----

  /** Player n's seat, made when first asked for. */
  seat (n = 1): PlayerSeat {
    const found = this.seats.find((x) => x.number === n)
    if (found) return found
    const emit: Emit = (name, d) => this.emit(name, d, { player: n })
    let voice: { id: number, channel?: number } | null = null
    // The selected droid's report on the map and information screens (common/Speech.ts): its voice is a sample at a
    // random period, 447 - 16 + 0/16/32/48 against the recorded 447
    const speech = new Speech({
      random: this.aliens.random,
      texts: this.messages.text,
      words: this.messages.words,
      word: (w) => this.word(w, s),
      sound: (id, channel) => { voice = { id, channel } },
      period: (r) => { if (voice) emit('sound', Object.assign(voice, { rate: 447 / (447 - 16 + r) })) }
    })
    const map = new MapScreenState({
      data: this.data.screens,
      speech,
      droids: this.droids,
      random: this.aliens.random,
      state: () => this.screenState(s),
      speaker: (slot) => this.speaker(slot, s),
      emit
    })
    const s: PlayerSeat = new PlayerSeat({ number: n, screen: new ScreenMode(), map, speech })
    this.seats.push(s)
    this.seats.sort((a, b) => a.number - b.number)
    return s
  }

  /** A player joins (their seat). */
  join (n: number): PlayerSeat {
    return this.seat(n)
  }

  /** A player leaves: their officer, if any, stands where he is until a player takes him. */
  leave (n: number): void {
    const s = this.seats.find((x) => x.number === n)
    if (!s) return
    if (s.officer !== null) this.crew[s.officer].seat = null
    this.seats.splice(this.seats.indexOf(s), 1)
  }

  /** The officer player n plays, or null. */
  officerOf (n = 1): Officer | null {
    const s = this.seats.find((x) => x.number === n)
    return s && s.officer !== null ? this.crew[s.officer] : null
  }

  /** The number of the player who plays officer k, or null. */
  takenBy (k: number): number | null {
    const s = this.seats.find((x) => x.officer === k)
    return s ? s.number : null
  }

  /** The officers in play (awake), in player order, then those no player plays now. */
  playing (): Officer[] {
    const out: Officer[] = []
    for (const s of this.seats) if (s.officer !== null && this.crew[s.officer].awake) out.push(this.crew[s.officer])
    for (const o of this.crew) if (o.awake && !out.includes(o)) out.push(o)
    return out
  }

  /** Player 1's officer, or the officer woken last: the officer of the original's one-player game. */
  get me (): Officer {
    return this.officerOf(1) || this.crew[this.lastWoken || 0]
  }

  // How the aliens and droids see an officer
  describe (o: Officer): OfficerSight {
    const exposed = !this.lifts.busy(o.k) && !o.mover.carried && !o.outside.active && !o.hatch && !o.piloting
    return { k: o.k, x: o.body.x, y: o.body.y, z: o.body.z, zone: o.zone, anim: o.mover.anim, alive: !o.player.dead, exposed }
  }

  // The officer in play nearest a point (X + Y distance), as the aliens and droids see him: the nearest living one,
  // or with none alive the nearest dead one (one officer alone is the original's); with none in play, nobody
  officerNear (at?: MapPoint | null): OfficerSight {
    let best: Officer | null = null
    let bestDistance = Infinity
    for (const o of this.playing()) {
      const d = (at ? Math.abs(o.body.x - at.x) + Math.abs(o.body.y - at.y) : 0) + (o.player.dead ? 1e9 : 0)
      if (d < bestDistance) {
        best = o
        bestDistance = d
      }
    }
    return best ? this.describe(best) : { x: 0, y: 0, z: 0, zone: undefined, anim: 0, alive: false, exposed: false }
  }

  // A dead officer's body lying in a zone, not yet risen (the aliens there gather round it), or null
  corpseIn (zone: number): { x: number, y: number, zone: number } | null {
    for (const o of this.playing()) {
      if (typeof o.player.corpse === 'number' && o.zone === zone) return { x: o.body.x, y: o.body.y, zone: o.zone }
    }
    return null
  }

  // The first of the officers and the droids' records within 4 in X and Y and 32 in Z of a point (the original's
  // contact test), for a plasmozomb's bump
  // (an officer free to be taken first, so a plasmozomb risen on its own corpse can still take a living one)
  contactAt (at: { x: number, y: number, z: number }): OfficerContact | DroidContact | null {
    const hits = this.playing().map((o) => o.contact(at)).filter((h): h is OfficerContact => !!h)
    if (hits.length) return hits.find((h) => h.free) || hits[0]
    const near = (b: { x: number, y: number, z: number }) => Math.abs(b.x - at.x) <= 4 && Math.abs(b.y - at.y) <= 4 && Math.abs(b.z - at.z) <= 32
    for (const d of this.droids.slots) {
      if (!d || !d.record || !near(d.record.body)) continue
      const r = d.record
      return {
        id: d.id,
        x: r.body.x,
        y: r.body.y,
        exploding: r.mover.anim === 8,
        hold: () => {
          r.delay = 7
          this.droids.restart(r, 0)
          this.droids.hurt(d)
        }
      }
    }
    return null
  }

  // A plasmozomb's grab ends on the officer it bumped
  grab (r: AlienRecord): ReturnType<Officer['grab']> {
    const o = this.crew[r.officer !== undefined ? r.officer : this.me.k]
    return o.grab(r)
  }

  // An officer has left play (dead or asleep): his player is back on the commander screen (or, all three dead,
  // the game is over)
  left (o: Officer, allDead: boolean): void {
    if (allDead) this.over = true
    this.emit('left', { allDead }, o.k)
    if (o.seat) o.seat.officer = null
    o.seat = null
  }

  // ---- The tick ----

  /**
   * One logic tick. Each player's command (`{ player, up, down, left, right, fire, actions }`) goes to their
   * officer; their actions are done first.
   * @param commands
   */
  tick (commands: StationCommand[] = []): GameEvent[] {
    for (const c of commands) {
      const s = this.seat(c.player)
      s.command = c
      for (const a of c.actions || []) this.act(a, { number: c.player })
    }
    for (const o of this.crew) {
      o.command = o.seat ? o.seat.command : Stick.none()
      // Standing in an open cryo pod is this tick's (the pod's rectangle sets it as he moves)
      o.inPodRect = false
    }
    this.stationTick.run()
    for (const o of this.playing()) o.updateZone()
    for (const s of this.seats) this.seatKeys.upkeep(s)
    // The last officer dead: every player is told (the game is over once the last of them leaves his officer)
    // One officer left alive: his player is warned (everyone, while no one plays him)
    if (!this.lastWarned && this.officers.count === 1) {
      this.lastWarned = true
      const last = this.crew[this.officers.alive.indexOf(true)]
      this.emit('message', { text: 'YOU ARE THE LAST OFFICER' }, last.seat ? { player: last.seat.number } : undefined)
    }
    if (!this.allDead && this.officers.count === 0) {
      this.allDead = true
      this.emit('all dead')
    }
    // The self-destruct's clock, in seconds
    if (this.aliens.clock(Geometry.tickTime)) this.lose('destruct')
    this.ticks++
    const events = this.events
    this.events = []
    return events
  }

  // The cars' step, every tick (the droids' elevator queue first, then the cars), then each officer's command
  liftTick (): void {
    this.droids.lift.upkeep()
    const officers = this.playing()
    const arrivals = this.lifts.tick(officers.map((o) => o.liftView()))
    for (const o of officers) o.liftTick(arrivals.find((a) => a.k === o.k))
  }

  // The officers' movement scripts; the elevator's doorway flag is cleared first and set again by an officer in it
  officerMove (): void {
    this.lifts.inElevatorDoor = false
    for (const o of this.playing()) o.officerMove()
  }

  // The officers fire; a bulb console's figures turn while it shows
  officerFire (): void {
    for (const o of this.playing()) o.officerFire()
    for (const s of this.seats) if (s.screen.console !== null) this.bulbs.turn(this.bulbs.list[s.screen.console])
  }

  officerTargets (): ReturnType<Officer['officerTargets']> {
    const none: ReturnType<Officer['officerTargets']> = []
    return none.concat(...this.playing().map((o) => o.officerTargets()))
  }

  useHatch (c: Collider, to: { x: number, y: number, z: number }, body: { officer?: number }): ReturnType<Officer['useHatch']> { return this.crew[body.officer as number].useHatch(c, to) }

  inPod (collider: Collider, body: { officer?: number }): void { this.crew[body.officer as number].inPod(collider) }

  event<N extends EventName> (name: N, data?: EventData<N>): void { this.emit(name, data) }

  // After the shots: the sprays and jets, then the doors, then the cameras outside; with the pod running, its
  // background and stars (not while its pilot's screen is up)
  afterShots (): void {
    const officers = this.playing()
    for (const o of officers) o.outside.sprayTick(o.command.fire, this.aliens.tickCount)
    this.hatches.tick()
    for (const o of officers) if (o.outside.active) o.outside.camera()
    if (this.battlepod.active && !this.pilotSeesFullScreen()) this.battlepod.background()
  }

  // The suits of the officers outside drain
  drain (ticks: number): void {
    for (const o of this.playing()) if (o.outside.active) o.outside.drain(ticks)
  }

  // In modes 1-7 and 12 a screen's own routine runs instead of the station's drawing: each player's open screen,
  // or the Battlepod's update for its pilot
  screenTick (): void {
    for (const s of this.seats) {
      if (s.screen.terminal) continue
      if (s.map.tick()) continue
      const o = s.officer !== null ? this.crew[s.officer] : null
      if (o && o.piloting && !this.fullScreen(s)) {
        if (this.battlepod.tick(Stick.bits(o.command), o.command.fire, this.aliens.tickCount) === 'dock') o.fromBattlepod()
      }
    }
  }

  // The pointer's frame step (the tick's last): an officer collapsing or lying dead closes his player's map,
  // scanner, factory, bulb or terminal screen as going back to play does, unless he is in a door or drifting
  backToPlay (): void {
    for (const st of this.seats) {
      const o = st.officer !== null ? this.crew[st.officer] : null
      if (!o) continue
      const s = st.screen
      if (!o.player.dead || o.hatch || o.outside.drifting || o.outside.lowering) continue
      if (!(st.map.open || s.scanner || s.factory || s.console !== null || s.terminal)) continue
      if (st.map.open) st.map.finish(st.map.quit())
      s.scanner = false
      s.factory = false
      s.console = null
      s.terminal = false
      this.emit('silence', undefined, { player: st.number })
      this.emit('sound', { id: 0x16, channel: 2 }, { player: st.number })
    }
  }

  // ---- Views ----

  // The original's view origin for an officer's player, which decides which characters come on screen (set after
  // movement): his map x - 120 rounded down to 8 pixels, map y - 96, neither below 0; View Droid's camera on the map;
  // outside, his outside camera; in the Battlepod the scroll is far off, so nothing is near the view; dead and
  // risen, his plasmozomb
  viewOf (o: Officer): ViewOrigin {
    if (o.piloting) return FAR
    const s = o.seat
    const c = s && s.map.camera
    if (s && s.map.open && s.map.view && c) return { x: c.x, y: c.y }
    if (o.outside.active) return { x: o.outside.scroll.x, y: o.outside.scroll.y }
    // Dead and risen: his player's view follows his plasmozomb (while it lasts)
    const b = (o.player.corpse === 'risen' && this.aliens.zombieOf(o.k)) || o.body
    const p = PROJECTION.toScreen(b.x, b.y, b.z)
    return { x: Math.max(0, p.x - Geometry.view.focusX) & ~7, y: Math.max(0, p.y - Geometry.view.focusY) }
  }

  /** Player n's view's origin (player 1's by default). */
  viewOrigin (n = 1): ViewOrigin {
    const o = this.officerOf(n) || this.me
    return this.viewOf(o)
  }

  // The views characters stream near: every player's officer's (with `streaming`, only those whose screen lets
  // characters come on screen: not a full screen)
  views (streaming: boolean): ViewOrigin[] {
    const out: ViewOrigin[] = []
    for (const s of this.seats) {
      if (s.officer === null || !this.crew[s.officer].awake) continue
      if (streaming && !s.screen.streaming(s.map)) continue
      out.push(Object.assign(this.viewOf(this.crew[s.officer]), { window: s.window }))
    }
    return out
  }

  /** Whether a full screen shows instead of the station view for a player (player 1 by default). */
  fullScreen (s: PlayerSeat = this.seat(1)): boolean { return s.screen.full(s.map) }

  pilotSeesFullScreen (): boolean {
    const o = this.battlepod.pilot === undefined ? undefined : this.crew[this.battlepod.pilot]
    return !!(o && o.seat && this.fullScreen(o.seat))
  }

  // The characters the original draws this tick that matter to its random draws (StationTick.drawNoise), for each
  // player's view: the officers while waking, falling asleep or lying dead; droids in their factory bays
  drawnViews (): { origin: ViewOrigin, drawn: DrawnCharacter[] }[] {
    const out: { origin: ViewOrigin, drawn: DrawnCharacter[] }[] = []
    for (const s of this.seats) {
      const o = s.officer !== null ? this.crew[s.officer] : null
      if (!o || !o.awake) continue
      out.push({ origin: this.viewOf(o), drawn: this.drawn(s) })
    }
    return out
  }

  drawn (s: PlayerSeat = this.seat(1)): DrawnCharacter[] {
    const out: DrawnCharacter[] = []
    // A full screen (map, console, factory, terminal, archive) is drawn instead of the station view
    const own = s.officer !== null ? this.crew[s.officer] : null
    if (this.fullScreen(s) || (own && own.piloting)) return out
    const at = (id: number, state: number, b: { x: number, y: number, z: number }, height: number) => {
      const p = PROJECTION.toScreen(b.x, b.y, b.z)
      out.push({ id, state, mapX: p.x, mapY: p.y, width: 32, height })
    }
    for (const o of this.playing()) {
      const seen = o.player.drawnState()
      if (seen) at(0, seen.state, o.body, seen.height)
    }
    for (const d of this.droids.list) if (d.record && d.state === 7) at(d.id, 7, d.record.body, 32)
    return out
  }

  // ---- Events and actions ----

  /**
   * An event of the station: the station's own (a console, a bulb console or the factory desk opened, an
   * officer's suit empty, a promotion, a bulb exploded) is acted on here; every event is kept for the
   * tick's list (and, in the page, given to the client at once). `to` is an officer's number (his player's), a
   * `{ player }`, or nothing (everyone); an event whose data names an officer goes to his player. Returns the
   * event's data.
   */
  emit<N extends EventName> (name: N, given?: EventData<N>, to?: EventTo): unknown {
    // The data as it is raised: whichever event it is, an object may name the officer it is for
    let data: unknown = given
    const named = (d: unknown): number | undefined => d && typeof d === 'object' && 'officer' in d ? (d as { officer?: number }).officer : undefined
    const officer = to !== undefined && to !== null && typeof to === 'number' ? to : named(data) !== undefined ? named(data) as number : null
    const by = (): Officer => (officer !== null && this.crew[officer]) || this.me
    if (name === 'console') return this.openTerminal(by())
    if (name === 'bulb') return this.openConsole(by(), (data as OwnEvents['bulb']).number)
    if (name === 'factory') return this.openFactory(by())
    if (name === 'suit dead') return by().player.dieOutside()
    if (name === 'promote') {
      for (const k of this.officers.promote()) this.emit('message', { id: 0 }, k)
      return
    }
    if (name === 'exploded') {
      for (const s of this.seats) s.screen.console = null
      return this.lose('bulb', data as OwnEvents['exploded'])
    }
    // An officer named in the data only to address the event is not sent; one in an event given its own address is
    // the event's (the promotion letter's portrait)
    if ((to === undefined || to === null) && named(data) !== undefined) {
      const own: { officer?: number } = Object.assign({}, data as { officer?: number })
      delete own.officer
      data = own
    }
    let address: EventAddress | undefined
    if (to && typeof to === 'object') address = to
    else if (officer !== null) {
      const seat = this.crew[officer].seat
      if (!seat) return data
      address = { player: seat.number }
    }
    const event: GameEvent = address ? { name, data, to: address } : { name, data }
    this.events.push(event)
    if (this.client.emit) this.client.emit(name, data)
    return data
  }

  /**
   * What a player does besides moving and firing, from the client (a key, a click, a screen's button), done at
   * once. `player` is { number } (player 1 when not given). One of:
   *   { wake: k }                officer k woken for the player (the commander screen's choice); an officer awake
   *                              that no player plays is taken over instead
   *   { leave: true }            the player's officer left (to the commander screen)
   *   { map: name, ... }         the map or information screen: select { n }, choose { n }, quit, view, leave,
   *                              info, pickRoom, toggleView, order { zone }; click: true for a click (its sound)
   *   { mode: { ... } }          the player's full screens open or closed (ScreenMode's fields); mapQuit: true
   *                              closes the map
   *   { waitRelease: true }      the officer stands until the keys are let go
   *   { slider: 'x' | 'y', y }   the bulb console's slider set
   *   { commission: { port, type } }   a droid commissioned at the factory desk
   *   { newGame: true }          the game over (the menu's NEW)
   *   { over: true }             the game over (the end sequences)
   *   { letterDone: true }       the promotion letter put away
   *   { test: name }             a test set-up (?test=battlepod)
   *   { place: [x, y, z] }, { die: true }   for the test scripts: the officer moved, or killed
   * Returns the events it raised.
   */
  act (a: StationAction, player: { number: number } = { number: 1 }): GameEvent[] {
    const from = this.events.length
    const seat = this.seat(player.number)
    const ms = seat.map
    if (a.wake !== undefined) this.wake(seat, a.wake)
    // The player's window, for streaming (common/StreamArea.ts)
    if (a.window) {
      const w = a.window
      const n = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)))
      seat.window = { width: n(w.width, 1, 4096), height: n(w.height, 1, 4096), focusX: n(w.focusX, 0, 4096), focusY: n(w.focusY, 0, 4096) }
    }
    const o = seat.officer !== null ? this.crew[seat.officer] : null
    if (a.leave && o) o.leave()
    if (a.map) {
      const state = this.screenState(seat)
      const r = { sounds: a.click ? [{ id: 0x29, channel: 1 }] : [] }
      switch (a.map) {
        // (a slot's number, as the page sends it)
        case 'select': case 'choose': ms.choose(r, a.n as number, state); break
        case 'quit': case 'leave': ms.leave(r); break
        case 'view': if (ms.open && ms.viewGroup) ms.toggleView(r, state); break
        case 'info': ms.info(r, state); break
        case 'pickRoom': ms.pickRoom(r, state); break
        case 'toggleView': ms.toggleView(r, state); break
        case 'order': ms.order(r, a.zone); break
      }
      ms.finish(r)
    }
    if (a.mapQuit && ms.open) ms.finish(ms.quit())
    // (a page does not set its screens: its keys do, common/SeatKeys.ts)
    if (a.waitRelease !== undefined && o) o.waitRelease = a.waitRelease
    if (a.slider && seat.screen.console !== null) this.bulbs.setSlider(this.bulbs.list[seat.screen.console], a.slider, Number(a.y))
    if (a.key) this.seatKeys.press(seat, a.key, a.n)
    if (a.commission && o) this.factory.commission(a.commission.port, a.commission.type, this.officers.rank[o.k])
    if (a.newGame) this.over = true
    if (a.over) this.over = true
    if (a.letterDone) seat.screen.letter = false
    if (a.test === 'battlepod' && o) {
      // In front of Battlepod bay 0's door (walk down-left, -Y, to go in) with a wave falling on bay 0's sector
      Object.assign(o.body, { x: 1332, y: 744, z: 896 })
      this.aliens.side = 0
      this.aliens.count = 120
      this.emit('message', { text: 'TEST: BATTLEPOD BAY 0, WALK DOWN-LEFT' }, o.k)
    }
    // Test set-ups: a console, the factory desk or a data terminal opened for him, as a push on one opens it
    if (a.test === 'console' && o) this.openConsole(o, 0)
    if (a.test === 'factory' && o) this.openFactory(o)
    if (a.test === 'terminal' && o) this.openTerminal(o)
    if (a.test === 'letter' && o) {
      // A promotion letter for him now, as the eighth push on a console opens one
      this.officers.letters[o.k] = true
      this.openTerminal(o)
    }
    if (a.place && o) {
      Object.assign(o.body, { x: a.place[0], y: a.place[1], z: a.place[2] })
      // (a test script's place is in a zone)
      o.zone = this.world.regionAt(a.place[0], a.place[1], a.place[2])!.id as number
    }
    if (a.die && o) o.player.die()
    return this.events.splice(from)
  }

  // Officer k for a player: woken in his pod (refused while another player plays him, or he is dead); an officer
  // awake that no player plays (his player has gone) is taken over where he stands
  wake (seat: PlayerSeat, k: number): void {
    const o = this.crew[k]
    if (!o || !this.officers.alive[k] || (o.seat && o.seat !== seat)) return
    if (seat.officer !== null && seat.officer !== k) return
    seat.officer = k
    o.seat = seat
    this.lastWoken = k
    if (!o.awake) o.wake()
    o.updateZone()
  }

  // A data terminal, opened by the eighth push on a console: the officer stands until the keys are let go. With
  // a promotion letter waiting for him, the letter instead (the game held while it shows, for one player);
  // otherwise the terminal, to tune 0, the station running on
  openTerminal (o: Officer): unknown {
    const s = o.seat
    if (!s || s.screen.terminal || s.screen.letter || o.player.dead) return
    o.waitRelease = true
    const to = { player: s.number }
    if (this.officers.letters[o.k]) {
      this.officers.letters[o.k] = false
      s.screen.letter = true
      return this.emit('letter', { officer: o.k, rank: this.officers.rank[o.k] }, to)
    }
    s.screen.terminal = true
    s.terminalZone = o.zone
    this.emit('terminal', undefined, to)
    this.emit('tune', 0, to)
  }

  /** A seat's terminal while it is open: the zone it was opened in and its STATUS line ({ number, text }); else null. */
  terminalOf (s: PlayerSeat): PlayerSeat['terminal'] {
    if (!s.screen.terminal || !this.terminalStatus || s.officer === null) return null
    const o = this.crew[s.officer]
    // (his zone is set: he is in play)
    const zone = o.zone as number
    const openZone = s.terminalZone === undefined ? zone : s.terminalZone
    const status = this.terminalStatus.of(zone, openZone, {
      levels: this.aliens.levels,
      counts: this.aliens.counts,
      bulbs: this.bulbs.list,
      pods: this.officers.pods,
      building: this.droids.list.filter((d) => d.building).length
    })
    return { openZone, status }
  }

  // The bulb console: opened by pushing a bulb console facing +X, with sound $1E
  openConsole (o: Officer, n: number): void {
    const s = o.seat
    if (!s || s.screen.console !== null || o.waitRelease || o.player.dead) return
    s.screen.console = n
    o.waitRelease = true
    this.emit('sound', { id: 0x1e, channel: 2 }, o.k)
  }

  // The factory desk, with sound $0A
  openFactory (o: Officer): void {
    const s = o.seat
    if (!s || s.screen.factory || o.waitRelease || o.player.dead) return
    s.screen.factory = true
    o.waitRelease = true
    this.emit('factory desk', undefined, o.k)
    this.emit('sound', { id: 0x0a, channel: 0 }, o.k)
  }

  // The game is lost: a bulb exploded (its number), or the self-destruct ran out
  lose (text: 'bulb' | 'destruct', bulb = 0): void {
    this.over = true
    this.emit('lost', { text, bulb })
  }

  // ---- What the screens read ----

  // The word table as the original rewrites it for a player's officer: 48 his name, 51 his rank, 63 both
  word (n: number, s: PlayerSeat = this.seat(1)): string {
    const k = s.officer
    if (k !== null && n === 48) return this.messages.words[48 + k]
    if (k !== null && n === 51) return this.messages.words[51 + this.officers.rank[k]]
    if (n === 63) return this.officers.title(k)
    return this.messages.words[n]
  }

  // The game as a player's screens read it: entities 0-13 (0 the player's officer), the hull aliens, the zone counts
  screenState (s: PlayerSeat = this.seat(1)): ScreenState {
    const ent = (st: number, zone: number, destination: number, x: number, y: number, z: number, cls: number, stats: number[]): ScreenEntity => {
      const p = PROJECTION.toScreen(x, y, z)
      return { state: st, zone, destination, mapX: p.x, mapY: p.y, cls, stats }
    }
    const o = s.officer !== null ? this.crew[s.officer] : null
    const entities: ScreenEntity[] = []
    entities[0] = o && o.awake
      ? ent(o.player.dead ? 0x0f : 0, o.zone as number, o.zone as number, o.body.x, o.body.y, o.body.z, 0, o.player.stats)
      : { state: 0xff }
    for (const d of this.droids.list) {
      const b = d.record ? d.record.body : d
      const cls = d.building ? d.building.type | 0x80 : d.model === null || d.model === undefined ? 0xff : d.model
      entities[d.id] = d.state === 0xff && !d.building ? { state: 0xff, cls } : ent(d.state, d.zone, d.e, b.x, b.y, b.z, cls, d.stats)
    }
    for (let id = 11; id <= 13; id++) {
      const e = this.aliens.entities[id]
      if (!e || e.state === 0xff) entities[id] = { state: 0xff }
      else {
        const b = e.record ? e.record.body : e
        entities[id] = ent(e.state, e.zone, e.e, b.x, b.y, b.z, 10, [e.health || 0, 0, 0])
      }
    }
    const hull: { mapX: number, mapY: number }[] = []
    for (const e of this.aliens.entities) {
      if (e && e.id >= 15 && e.state === 1) {
        const b = e.record ? e.record.body : e
        const p = PROJECTION.toScreen(b.x, b.y, b.z)
        hull.push({ mapX: p.x, mapY: p.y })
      }
    }
    return {
      tick: this.aliens.tickCount,
      entities,
      hull,
      counts: this.aliens.counts,
      suit: !!(o && o.outside.active),
      officer: o ? o.k : 0,
      officerState: o && o.player.dead ? 0x0f : 0
    }
  }

  // Who a player's speech is about: the selected droid, or for slot 0 their officer (entity 0)
  speaker (n: number, s: PlayerSeat = this.seat(1)): Speaker | null {
    const o = s.officer !== null ? this.crew[s.officer] : this.me
    if (!n) return { id: 0, model: 0, state: 0, stats: o.player.stats || [0, 0, 0], cause: 0, zone: o.zone, e: o.zone }
    return this.droids.list.find((d) => d.id === n) || null
  }

  // ---- Snapshots ----

  /**
   * The station's whole state as plain data, for sending to a client or comparing: every part's own snapshot, and
   * the order of the bodies in the world (collisions are tested in that order).
   */
  snapshot () {
    const alienSlot = (b: unknown) => this.aliens.records.findIndex((r) => r && r.body === b)
    return {
      ticks: this.ticks,
      over: this.over,
      allDead: !!this.allDead,
      lastWarned: !!this.lastWarned,
      round: this.round || 0,
      lastWoken: this.lastWoken || 0,
      consolePushes: this.rules.consolePushes,
      map: this.map.snapshot(),
      // Each seat with the droid models its officer may commission (the factory desk shows them) and, while its
      // terminal is open, the terminal's STATUS line
      seats: this.seats.map((s) => Object.assign(s.snapshot(), { models: this.factory.models(s.officer !== null ? this.officers.rank[s.officer] : 0), terminal: this.terminalOf(s) })),
      lifts: this.lifts.snapshot(),
      shots: this.shots.snapshot(),
      aliens: this.aliens.snapshot(),
      droids: this.droids.snapshot(),
      bulbs: this.bulbs.snapshot(),
      factory: this.factory.snapshot(),
      officers: this.officers.snapshot(),
      hatches: this.hatches.snapshot(),
      battlepod: this.battlepod.snapshot(),
      crew: this.crew.map((o) => Object.assign(o.snapshot(), { outside: o.outside.snapshot(), seat: o.seat ? o.seat.number : null })),
      bodies: this.world.bodies.map((b): BodyRef => b.player ? ['officer', b.officer as number] : b.alien ? ['alien', alienSlot(b)] : b.droid ? ['droid', (b.owner as Droid).id] : ['other'])
    }
  }

  /** Puts the station back as a snapshot says (a station built from the same data). */
  restore (s: StationView): void {
    this.ticks = s.ticks
    this.over = s.over
    this.allDead = s.allDead
    this.lastWarned = !!s.lastWarned
    this.round = s.round || 0
    this.lastWoken = s.lastWoken
    this.rules.consolePushes = s.consolePushes
    this.map.restore(s.map)
    this.lifts.restore(s.lifts)
    this.shots.restore(s.shots)
    this.aliens.restore(s.aliens)
    this.droids.restore(s.droids)
    this.bulbs.restore(s.bulbs)
    this.factory.restore(s.factory)
    this.officers.restore(s.officers)
    this.hatches.restore(s.hatches)
    this.battlepod.restore(s.battlepod)
    // The seats: those in the snapshot, in its order
    this.seats = this.seats.filter((x) => s.seats.some((y) => y.number === x.number))
    for (const x of s.seats) this.seat(x.number).restore(x, (id) => this.droids.droid(id))
    s.crew.forEach((c, k) => {
      const o = this.crew[k]
      const { outside, seat, ...own } = c
      o.restore(own)
      o.outside.restore(c.outside, o.body)
      o.seat = c.seat === null ? null : this.seat(c.seat)
    })
    this.world.bodies = s.bodies.map(([kind, n = -1]) => kind === 'officer' ? this.crew[n].body : kind === 'alien' ? this.aliens.records[n]!.body : this.droids.list.find((d) => d.id === n)!.record!.body)
    // The cryo pods' rectangles follow the officers' pods
    this.crew[0].setPods()
  }
}
