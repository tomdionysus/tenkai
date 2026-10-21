// One logic tick of the whole game, in the order of the original's main loop, kept apart from the
// game's drawing and input so tools/stationcheck.ts can run the same tick headless against the original:
//
//   waves; characters released and taken by the view (droids before aliens, by id);
//   off-screen aliens, six of them, then one droid; the lifts and the officer's command (the lifts at
//   the start of the officer's update, then his input), the on-screen AI of droids, then aliens; every movement
//   script, the officer's first; shots and cooldowns; then the station (the station rules' part: the factory,
//   recovery, zone counts, bulbs, levels, out of control, gravity).
//
// The random numbers are drawn in the same order as the original's. The station `g` holds aliens, droids, shots, factory,
// officers and bulbs, and the officer's parts: liftTick(), officerMove(), officerFire(), officerTargets(), event(),
// and backToPlay() (the end of the tick: a full screen closed for a fallen officer, in the pointer's frame).

import type { Aliens } from './Aliens.ts'
import type { Droids } from './Droids.ts'
import type { Shots, ShotTarget } from './Shots.ts'
import type { Factory } from './Factory.ts'
import type { Officers } from './Officers.ts'
import type { Bulbs } from './Bulbs.ts'
import type { Emit, MapPoint } from './types.ts'

/** A character the original draws this tick, for its random draws: its id and state, its map place and size. */
export interface DrawnCharacter {
  id: number
  state: number
  mapX: number
  mapY: number
  width: number
  height: number
  outside?: boolean
}

/** What a tick runs: the station's parts and the officer's, looked up as each tick runs. */
export interface StationTickGame {
  aliens: Aliens
  droids: Droids
  shots: Shots
  factory: Factory
  officers: Officers
  bulbs: Bulbs
  liftTick (): void
  officerMove (): void
  officerFire (): void
  officerTargets (): ShotTarget[]
  event: Emit
  afterShots? (): void
  screenTick? (): void
  drain? (ticks: number): void
  outside?: { active: boolean, drain (ticks: number): void }
  backToPlay? (): void
  drawn? (): DrawnCharacter[]
  drawnViews? (): { origin: MapPoint, drawn: DrawnCharacter[] }[]
  viewOrigin? (): MapPoint
  view? (): MapPoint
}

export class StationTick {
  declare g: StationTickGame

  /** @param g The station's parts and the officer's (above), looked up as each tick runs */
  constructor (g: StationTickGame) {
    this.g = g
  }

  /** One logic tick. */
  run (): void {
    const g = this.g
    const A = g.aliens
    const D = g.droids
    A.beginTick()
    D.beginTick()
    A.waves()
    A.releaseFar()
    D.releaseFar()
    D.takeNear()
    A.takeNear()
    A.offScreenPhase()
    D.offScreenPhase()
    g.liftTick()
    D.aiPhase()
    A.aiPhase()
    g.officerMove()
    g.officerFire()
    D.movePhase()
    A.movePhase()
    g.shots.tick([...A.targets(), ...D.targets(), ...g.officerTargets()])
    A.coolDown()
    D.coolDown()
    if (g.afterShots) g.afterShots()
    this.drawNoise()
    // In modes 1-7 and 12 the mode's own routine is drawn instead of the station: the map's speech
    if (g.screenTick) g.screenTick()
    g.factory.tick()
    for (const k of g.officers.tick(A.counts[6])) g.event('message', { id: 45, param: k })
    A.countZones()
    g.bulbs.tick()
    if (g.drain) g.drain(A.tickCount)
    else if (g.outside && g.outside.active) g.outside.drain(A.tickCount)
    if ((A.tickCount & 7) === 0) A.wearSystems()
    D.stationPhase()
    // Then the pointer's frame: out of play, in modes 0-5 and 7 (the pointer, the map screens, the scanner, a
    // data terminal...), an officer collapsing or dead (his state & $1F is $0E or $0F) goes back to play
    // (mode $FF), so from the next tick characters come on
    // screen again. `g.backToPlay()` is the game's part.
    if (g.backToPlay) g.backToPlay()
  }

  // The original's drawing (after the camera and before the station) draws random numbers for some
  // characters (in its sprite effects), so the remake makes the same draws: the officer waking or falling asleep in a
  // cryo pod (states 7, $0D) shimmers, 384 numbers; anyone else in state 7 (a droid in its factory bay), and the
  // dead officer inside (state $0F), get a random mask, 512. Only characters actually drawn count (the view's test: map x
  // within origin x - width .. + 256, top within origin y - height .. + 128). `g.drawn()` lists them as
  // { id, state, mapX, mapY, width, height }; the view origin is `g.view()`.
  drawNoise (): void {
    const g = this.g
    if (!g.drawn) return
    // Each player's view, in player order (a station with players gives them as drawnViews()); a view is given
    // by one of viewOrigin() and view()
    const origin = (): MapPoint => g.viewOrigin ? g.viewOrigin() : (g.view as () => MapPoint)()
    for (const { origin: o, drawn } of g.drawnViews ? g.drawnViews() : [{ origin: origin(), drawn: g.drawn() }]) this.drawNoiseIn(o, drawn)
  }

  drawNoiseIn (v: MapPoint, drawn: DrawnCharacter[]): void {
    const random = this.g.aliens.random
    for (const c of drawn) {
      if (!(c.mapX > v.x - c.width && c.mapX < v.x + 256)) continue
      const top = c.mapY - c.height
      if (!(top > v.y - c.height && top < v.y + 128)) continue
      let n = 0
      if (c.state === 7 || c.state === 0x0d) n = c.id === 0 ? 384 : 512
      else if (c.state === 0x0f && !c.outside) n = 512
      for (let i = 0; i < n; i++) random.next()
    }
  }
}
