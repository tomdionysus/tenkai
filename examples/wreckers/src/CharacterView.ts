// The characters drawn in the station view: the crew (each officer in his own colours), the aliens on screen (an
// entity per record, as many as the station has), the droids, the shots and the lift cars. Each frame they are
// placed from this page's copy of the station, sliding between their last two ticks' positions so they move
// smoothly although the world moves in the original's steps (Tenkai's Trails keeps where each was at the tick
// before).

import { Entity } from '../../../index.ts'
import type { IsometricScene, IsometricWorld, Sheet, TrailPosition, Trails, WorldPosition } from '../../../index.ts'
import type { Station } from '../common/Station.ts'
import type { Officer } from '../common/Officer.ts'

/** A character's entity in the station view: where it is drawn, the body it follows and the zone hiding it. */
export type StationEntity = Entity & {
  world?: WorldPosition | null
  body?: { x: number, y: number, z?: number }
  zone?: string
}

/** A piece of a lift car in the station view: the car's number. */
export type CarEntity = StationEntity & { car: number }

/** The characters' sheets: one per officer (and each frozen grey), the alien's, droid's, shot's and cars'. */
export interface CharacterSheets {
  officers: Sheet[]
  frozen: Sheet[]
  alien: Sheet
  droid: Sheet
  shot: Sheet
  car: Sheet
  carRight: Sheet
}

/** How many frames each sheet has before its mirrored ones. */
export interface CharacterFrames {
  officer: number
  alien: number
  droid: number
}

/** The parts of a {@link CharacterView}. */
export interface CharacterViewParts {
  view: IsometricScene
  world: IsometricWorld
  station: Station
  sheets: CharacterSheets
  frames: CharacterFrames
  zombieFaces: number[]
  trails: Trails
  thawSeconds?: number
  now: () => number
}

export class CharacterView {
  declare thawSeconds: number
  declare now: () => number
  /** When each officer began to thaw (by now), while he fades from grey */
  declare thawFrom: Array<number | null>
  declare view: IsometricScene
  declare world: IsometricWorld
  declare station: Station
  declare sheets: CharacterSheets
  declare frames: CharacterFrames
  declare zombieFaces: number[]
  declare trails: Trails
  declare crew: StationEntity[]
  declare frost: StationEntity[]
  declare shots: StationEntity[]
  declare cars: CarEntity[]
  declare droids: StationEntity[]
  declare aliens: StationEntity[]

  /**
   * @param parts
   * @param parts.view The station view the entities are placed in
   * @param parts.world For a character's zone (its occluders)
   * @param parts.station This page's copy of the station (its crew, aliens, droids, shots, lifts)
   * @param parts.sheets { officers (one per officer), frozen, alien, droid, shot, car, carRight }
   * @param parts.frames How many frames each sheet has before its mirrored ones: { officer, alien, droid }
   * @param parts.zombieFaces Each officer's face frame, a plasmozomb's first frame
   * @param parts.trails Where each character was at the last two ticks
   * @param parts.thawSeconds How long an officer takes to fade from frozen grey to his colours as he
   *   wakes (the length of the wake sound)
   * @param parts.now Milliseconds (performance.now)
   */
  constructor ({ view, world, station, sheets, frames, zombieFaces, trails, thawSeconds = 3.4, now }: CharacterViewParts) {
    this.thawSeconds = thawSeconds
    this.now = now
    // When each officer began to thaw (by now), while he fades from grey
    this.thawFrom = [null, null, null]
    this.view = view
    this.world = world
    this.station = station
    this.sheets = sheets
    this.frames = frames
    this.zombieFaces = zombieFaces
    this.trails = trails
    // One entity per crew member, each in his own colours: this player's officer and the others'
    this.crew = sheets.officers.map((sheet, k) => {
      const e: StationEntity = view.place('officer' + k, new Entity({ sheet, tile: [9, 0] }), 1020, 348, 896)
      e.visible = false
      return e
    })
    // Over each, while he thaws, the same frame in frozen grey, fading out
    this.frost = sheets.frozen.map((sheet, k) => {
      const e: StationEntity = view.place('frost' + k, new Entity({ sheet, tile: [9, 0] }), 1020, 348, 896)
      e.visible = false
      e.sortOffset = 0.01
      return e
    })
    // The shots, each shown by one of a pool of entities
    this.shots = []
    for (let i = 0; i < 32; i++) {
      const e: StationEntity = view.place('shot' + i, new Entity({ sheet: sheets.shot, tile: [0, 0] }), 0, 0, 0)
      e.visible = false
      this.shots.push(e)
    }
    // The lift cars: the elevator's platform ring and the shuttle cars, drawn with the characters. The elevator is
    // one sprite (frame 0); a shuttle two side by side, frame 1 at the car and frame 2 32 pixels to its right. Each
    // piece is hidden by the occluders of the car's own zone (34 + car), and is drawn before a character at its
    // depth, as the original's depth sort takes objects first
    this.cars = []
    station.lifts.cars.forEach((car, i) => {
      const pieces: [Sheet, number][] = car.shuttle ? [[sheets.car, 1], [sheets.carRight, 2]] : [[sheets.car, 0]]
      pieces.forEach(([sheet, frame], k) => {
        const e: CarEntity = Object.assign(view.place('car' + i + '-' + k, new Entity({ sheet, tile: [frame, 0] }), car.x, car.y, car.z), { car: i })
        e.body = car
        e.zone = 'zone' + (34 + i)
        e.sortOffset = -0.5
        this.cars.push(e)
      })
    })
    this.droids = station.droids.list.map((d) => {
      const e: StationEntity = view.place('droid' + d.id, new Entity({ sheet: sheets.droid, tile: [0, 0] }), d.x, d.y, d.z)
      e.visible = false
      return e
    })
    // An entity for each of the aliens' records (more as the station needs them: showAliens)
    this.aliens = []
    this.reset()
  }

  /** Forget where things were (a new officer woken, a new game): the next frames draw them where they are. */
  reset (): void {
    this.trails.clear()
  }

  /**
   * After a tick: where each character was at the last two ticks, by officer, lift car, droid id and alien slot
   * (with the entity in it).
   */
  afterTick (): void {
    const st = this.station
    const pairs: [string, TrailPosition][] = []
    st.crew.forEach((o) => pairs.push(['o' + o.k, o.body]))
    st.lifts.cars.forEach((c, i) => pairs.push(['c' + i, c]))
    for (const r of st.droids.records) pairs.push(['d' + r.droid.id, r.body])
    st.aliens.records.forEach((r, i) => { if (r) pairs.push(['a' + i + ':' + r.entity.id, r.body]) })
    this.trails.tick(pairs)
  }

  /** Officer k's entity. */
  officer (k: number): StationEntity {
    return this.crew[k]
  }

  /**
   * Every character placed for this frame, `a` (0 to 1) of the way from the last tick's positions to this tick's;
   * `me` is this player's officer (falling spores are seen only outside, near him).
   */
  update (a: number, me: Officer): void {
    this.showAliens(a, me)
    this.showDroids(a)
    const lifts = this.station.lifts
    for (const e of this.cars) {
      const car = lifts.cars[e.car]
      e.world = this.trails.between('c' + e.car, car, a)
    }
    const shots = this.station.shots
    this.shots.forEach((e, i) => {
      const shot = shots.list[i]
      e.visible = !!shot
      if (!shot) return
      e.world = { x: shot.x, y: shot.y, z: shot.z }
      e.tile = [shots.frame(shot), 0]
    })
    this.station.crew.forEach((o, k) => {
      this.showOfficer(o, this.crew[k], a)
      this.showFrost(o, this.crew[k], this.frost[k])
    })
  }

  // An officer waking: the frozen grey frame over his own, its alpha falling from 1 to 0 over thawSeconds from
  // the first frame this page sees him thaw (his waking ticks, player.frozen, shorter than the sound, start it)
  showFrost (o: Officer, e: StationEntity, frost: StationEntity): void {
    const k = o.k
    if (o.awake && o.player.frozen > 0 && this.thawFrom[k] === null) this.thawFrom[k] = this.now()
    const t = this.thawFrom[k] === null ? 1 : (this.now() - this.thawFrom[k]) / 1000 / this.thawSeconds
    if (t >= 1 || !o.awake || !e.visible) {
      if (t >= 1 || !o.awake) this.thawFrom[k] = null
      frost.visible = false
      return
    }
    frost.visible = true
    frost.alpha = 1 - t
    // As the officer is, so the same occluders (the pod's door) hide it
    frost.world = e.world
    frost.body = e.body
    frost.zone = e.zone
    frost.tile = e.tile
  }

  /** The officers seen while the station says so (before each draw). */
  showCrew (): void {
    this.station.crew.forEach((o, k) => { this.crew[k].visible = o.shown })
  }

  /**
   * What the view follows indoors for an officer: him, or once he is dead and risen his plasmozomb (as drawn,
   * between its ticks) while it lasts.
   */
  followed (o: Officer): WorldPosition {
    if (o.player.dead && o.player.corpse === 'risen') {
      const i = this.station.aliens.records.findIndex((r) => r && r.entity.id === 11 + o.k)
      const world = i >= 0 && this.aliens[i] && this.aliens[i].world
      if (world) return world
    }
    // Placed in the view, so it has its world
    return this.crew[o.k].world!
  }

  // An officer's entity, between his ticks' positions (a fraction a of the way): his frame, or outside his suit's
  // frame bobbing (a lower frame height draws him lower) in zone 39 or 40; riding, his car's zone (34 + car), so
  // its occluders hide him as they hide the car
  showOfficer (o: Officer, e: StationEntity, a: number): void {
    const body = o.body
    e.body = body
    const at = this.trails.between('o' + o.k, body, a)
    e.world = at
    let f = o.mover.frame
    const region = this.world.regionAt(body.x, body.y, body.z)
    if (o.outside.active) {
      f = o.outside.frame
      at.z -= 34 - o.outside.height
      e.zone = 'zone' + o.outside.zone
    } else if (region) e.zone = region.name
    const car = this.station.lifts.riding(o.k)
    if (car) e.zone = 'zone' + (34 + car.car)
    e.tile = [(f & 0x7f) + (f & 0x80 ? this.frames.officer : 0), 0]
  }

  // The aliens on screen: each record's entity, between its last two positions. A spore still falling is not
  // seen inside (the original moves it out of the way for the draw)
  showAliens (a: number, me: Officer): void {
    const records = this.station.aliens.records
    while (this.aliens.length < records.length) {
      const e: StationEntity = this.view.place('alien' + this.aliens.length, new Entity({ sheet: this.sheets.alien, tile: [0, 0] }), 0, 0, 0)
      e.visible = false
      this.aliens.push(e)
    }
    this.aliens.forEach((e, i) => {
      const r = records[i]
      // Falling spores are seen only outside, within 40 of the officer
      e.visible = !!r && (r.state !== 0 || (me.outside.active && Math.abs(r.body.x - me.body.x) <= 40 && Math.abs(r.body.y - me.body.y) <= 40))
      if (!r || !e.visible) return
      e.world = this.trails.between('a' + i + ':' + r.entity.id, r.body, a)
      e.body = r.body
      const region = this.world.regionAt(r.body.x, r.body.y, r.body.z)
      if (region) e.zone = region.name
      let f = r.mover.frame
      // A plasmozomb's first frame is its officer's own (the original points frame 34 at it)
      if (r.entity.id >= 11 && r.entity.id <= 13 && (f & 0x7f) === 34) f = (f & 0x80) | this.zombieFaces[r.entity.id - 11]
      e.tile = [(f & 0x7f) + (f & 0x80 ? this.frames.alien : 0), 0]
    })
  }

  // The droids on screen, as the aliens are shown
  showDroids (a: number): void {
    const list = this.station.droids.list
    this.droids.forEach((e, i) => {
      const d = list[i]
      const r = d.record
      e.visible = !!r
      if (!r) return
      e.world = this.trails.between('d' + d.id, r.body, a)
      e.body = r.body
      const region = this.world.regionAt(r.body.x, r.body.y, r.body.z)
      if (region) e.zone = region.name
      const f = r.mover.frame
      e.tile = [(f & 0x7f) + (f & 0x80 ? this.frames.droid : 0), (d.model || 1) - 1]
    })
  }
}
