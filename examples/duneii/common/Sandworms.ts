// The sandworms, as the original's UNIT.EMC sandworm script and OpenDUNE's functions for it have them (the script
// itself not run: its steps here; its Delays in game ticks, as OpenDUNE's General_Delay counts them). A worm waits 120
// game ticks when it first moves, then hunts: its target the unit
// scoring best (Unit_Sandworm_FindBestTarget: one the player has seen, on sand, a wheeled vehicle 5000, tracked or a
// harvester 1000, on foot 100, four times as much moving or reloading, divided by its distance in tiles rounded up,
// doubled under 2 tiles; the last of equals). It slithers to it over sand, waiting on each tile until its script looks again,
// and swallows it on its tile (Unit_Fire's sandworm case: gone, the swallow explosion, its roar), then waits 12 script ticks (60 game ticks); after three meals it leaves (its Die). A worm
// guarding an area that has gone more than ten tiles from where it began goes back there; with no target it looks
// again after 60 game ticks. One lying in ambush waits (looking every 60-120 game ticks) until a person's house sees it, then
// hunts (the script's ambush loop: Hunt, the script begun again). Hurt below half its hit points it dies (Unit_Damage), in a burst of spice five tiles round
// (the remake's). The Fremen's own are never its prey (the remake's: the
// original's worm is the Fremen's, and eats only another house's). When a house a person plays first sees a worm,
// Wormsign! with the worm's roar, and once a game the sandworm hint (Unit_HouseUnitCount_Add: again after the house's sandworm timer, 8
// house ticks).

import { MapGrid } from './MapGrid.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { Production } from './Production.ts'
import type { Spice } from './Spice.ts'
import type { Unit } from './Unit.ts'
import type { UnitMover } from './UnitMover.ts'

/** The options of {@link Sandworms}. */
export interface SandwormsOptions {
  mover: UnitMover
  catalogue: Catalogue
  spice: Spice
  hints: Production
}

export class Sandworms {
  declare mover: UnitMover
  declare catalogue: Catalogue
  declare spice: Spice
  declare hints: Production

  /**
   * @param options
   * @param options.mover
   * @param options.catalogue
   * @param options.spice
   * @param options.hints Shows a house's player a hint once a game (Production.hint)
   */
  constructor ({ mover, catalogue, spice, hints }: SandwormsOptions) {
    this.mover = mover
    this.catalogue = catalogue
    this.spice = spice
    this.hints = hints
  }

  static get SANDWORM () { return 25 }
  static get FREMEN () { return 3 }
  // Actions
  static get AREA_GUARD () { return 4 }
  static get AMBUSH () { return 8 }
  static get DIE () { return 10 }
  static get HUNT () { return 11 }
  // The script's waits in game ticks: its Delays (General_Delay takes game ticks), and Unit_Fire's 12 script ticks
  // (of 5 game ticks) after a meal
  static get WAKE () { return 120 }
  static get AFTER_MEAL () { return 12 * 5 }
  static get NOTHING_SEEN () { return 60 }
  static get MEALS () { return 3 }
  // Game ticks a worm waits on each tile it comes to before going on (its script's look every 10)
  static get STEP_WAIT () { return 10 }
  // How far (in tiles) a worm guarding an area goes before going back
  static get LEASH () { return 10 }
  // Target scores by movement type (foot, tracked, harvester, wheeled)
  static get SCORES (): number[] { return [100, 1000, 1000, 5000] }
  // The explosions: a swallow, and a killed worm's burst; the spice it leaves, as a bloom's
  static get SWALLOW () { return 13 }
  static get BURST () { return 19 }
  static get BURST_RADIUS () { return 5 }
  // DUNE.ENG's Wormsign!, MESSAGE.ENG's sandworm hint and its picture, the house ticks before Wormsign! again
  static get WORMSIGN () { return 78 }
  static get HINT () { return 28 }
  static get HINT_SPRITE () { return 105 }
  static get WARNING_TIMER () { return 8 }

  tick (battle: Battle): void {
    const now = battle.clock.timer
    for (const w of battle.units.all()) {
      if (w.type !== Sandworms.SANDWORM || w.hp <= 0) continue
      this.think(battle, w, now)
    }
    this.warn(battle)
  }

  think (battle: Battle, w: Unit, now: number): void {
    if (w.origin === undefined || w.origin < 0) {
      w.origin = w.tile
      w.amount = w.amount || Sandworms.MEALS
      w.next = now + Sandworms.WAKE
    }
    const most = this.catalogue.unit(w.type).hitpoints
    if (w.hp < most / 2) return this.killed(battle, w)
    if (w.action === Sandworms.DIE) return battle.units.vanish(w)
    this.pace(battle, w, now)
    if ((w.next || 0) > now) return
    if (w.action === Sandworms.AMBUSH) {
      if (this.seenByPlayer(battle, w.tile)) {
        w.action = Sandworms.HUNT
        w.next = now + Sandworms.WAKE
      } else w.next = now + Sandworms.NOTHING_SEEN + (battle.random.next() * Sandworms.NOTHING_SEEN >> 8)
      return
    }
    let target = this.prey(battle, w)
    if (target) {
      if (target.tile === w.tile) return this.eat(battle, w, target, now)
      if (!w.route.length || w.goal !== target.tile) this.mover.go(battle, w, target.tile)
      if (w.action === Sandworms.AREA_GUARD && MapGrid.distance(w.tile, w.origin) > Sandworms.LEASH) {
        w.target = null
        this.mover.go(battle, w, w.origin)
        return
      }
      target = this.best(battle, w)
      w.target = target ? { unit: target.id } : null
      return
    }
    target = this.best(battle, w)
    w.target = target ? { unit: target.id } : null
    if (!target) w.next = now + Sandworms.NOTHING_SEEN
  }

  /** The worm's target, while it is still there to be eaten. */
  prey (battle: Battle, w: Unit): Unit | null {
    const u = w.target && w.target.unit !== undefined ? battle.units.get(w.target.unit) : null
    if (!u || u.hp <= 0 || u.inside || u.house === Sandworms.FREMEN || u.house === w.house) return null
    return u
  }

  /** The unit the worm wants most (Unit_Sandworm_FindBestTarget), or null. */
  best (battle: Battle, w: Unit): Unit | null {
    let best: Unit | null = null
    let bestScore = 0
    for (const u of battle.units.all()) {
      const score = this.score(battle, w, u)
      if (score >= bestScore && score > 0) {
        best = u
        bestScore = score
      }
    }
    return best
  }

  /** A unit's score for the worm (Unit_Sandworm_GetTargetPriority), 0 for one it will not go for. */
  score (battle: Battle, w: Unit, u: Unit): number {
    if (u === w || u.hp <= 0 || u.inside || u.house === Sandworms.FREMEN || u.house === w.house) return 0
    if (!this.seenByPlayer(battle, u.tile) || !battle.landscape.isSand(u.tile)) return 0
    let score = Sandworms.SCORES[this.catalogue.unit(u.type).movementType] || 0
    if (u.route.length || u.reload) score *= 4
    const distance = MapGrid.sightDistance(w.tile, u.tile)
    if (distance !== 0 && score !== 0) score = Math.floor(score / distance)
    if (distance < 2) score *= 2
    return score
  }

  /** Whether a house a person plays has seen a tile (the original's player's unveiled map). */
  seenByPlayer (battle: Battle, tile: number): boolean {
    return battle.houses.all().some((h) => h.player && !h.computerRules && battle.landscape.hasSeen(h.number, tile))
  }

  /** A unit swallowed: gone, the swallow explosion, a meal fewer; with none left the worm leaves. */
  eat (battle: Battle, w: Unit, u: Unit, now: number): void {
    battle.units.vanish(u)
    battle.emit({ name: 'explosion', data: { type: Sandworms.SWALLOW, x: w.x, y: w.y } })
    this.roar(battle, w)
    w.target = null
    w.amount = (w.amount || Sandworms.MEALS) - 1
    w.next = now + Sandworms.AFTER_MEAL
    if (w.amount < 1) w.action = Sandworms.DIE
  }

  /** The worm's roar (its gun's sound in the unit table, the Amiga's effect 17), for the players who see it. */
  roar (battle: Battle, w: Unit): void {
    const voice = this.catalogue.unit(w.type).bulletSound
    for (const h of battle.houses.all()) {
      if (h.player && battle.landscape.hasSeen(h.number, w.tile)) battle.emit({ name: 'voice', data: { voice, tile: w.tile }, to: { player: h.player } })
    }
  }

  /**
   * The worm's pace (UNIT.EMC's move loop): having come to a tile it goes on to the next only when its script looks
   * again, every 10 game ticks (OpenDUNE's Unit_CalculateRoute starting each step), so it waits a while on each tile.
   */
  pace (battle: Battle, w: Unit, now: number): void {
    if (!w.route.length || (w.x & 255) !== 128 || (w.y & 255) !== 128 || w.pacedAt === w.tile) return
    w.pacedAt = w.tile
    w.holdUntil = now + Sandworms.STEP_WAIT
  }

  /** A worm hurt below half: gone in a burst, spice thrown five tiles round. */
  killed (battle: Battle, w: Unit): void {
    this.spice.field(battle.landscape, w.tile, Sandworms.BURST_RADIUS)
    battle.emit({ name: 'explosion', data: { type: Sandworms.BURST, x: w.x, y: w.y } })
    battle.units.vanish(w)
  }

  /** Wormsign! (and the hint, once a game) for a person's house that sees a worm, as its sandworm timer allows. */
  warn (battle: Battle): void {

    for (const h of battle.houses.all()) {
      if (!h.player || h.computerRules || h.timerSandwormAttack) continue
      const seen = battle.units.all().some((w) => w.type === Sandworms.SANDWORM && !w.inside && battle.landscape.hasSeen(h.number, w.tile))
      if (!seen) continue
      battle.emit({ name: 'message', data: { text: battle.strings[Sandworms.WORMSIGN] || '', importance: 1 }, to: { player: h.player } })
      battle.emit({ name: 'voice', data: { voice: this.catalogue.unit(Sandworms.SANDWORM).bulletSound, tile: -1 }, to: { player: h.player } })
      this.hints.hint(battle, h.number, Sandworms.HINT, Sandworms.HINT_SPRITE)
      h.timerSandwormAttack = Sandworms.WARNING_TIMER
    }
  }
}
