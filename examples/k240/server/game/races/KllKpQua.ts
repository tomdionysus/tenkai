// The Kll-Kp-Qua (scenario 1, easy): a hive under its queen. Without the queen's chamber or a hive the colony dies;
// it grows on protein; its hibernation hives store colonists for its colony ships. It attacks in a pattern: a salvo
// when the player's missiles come near, an intercept when a fleet does, else now and then a fleet and a salvo at a
// known colony.

import { AlienRace } from '../AlienRace.ts'
import type { Growth } from '../AlienRace.ts'
import type { Asteroid } from '../Asteroid.ts'
import type { AlienSettled } from '../types.ts'

export class KllKpQua extends AlienRace {
  powered (a: AlienSettled): boolean {
    return this.has(a, 103, 84)
  }

  /**
   * Without hibernation hives the pool is empty; without the queen's chamber or a hive the colony dies; without a
   * protein plant it starves a colonist a day (and every 16 days plans one); else 5 more colonists, and only when the
   * hives are full does the hibernation pool fill, 2 a day. Without power, every 16 days the power plan.
   */
  grow (a: AlienSettled): Growth {
    const c = a.colony
    if (!this.has(a, 109)) c.pool = 0
    if (!this.has(a, 104) || !this.has(a, 80)) return 'die'
    if (!this.has(a, 117)) {
      if (this.people(a, -1) === 'die') {
        c.population = 0
        return 'die'
      }
      this.plan(a, 6)
      return null
    }
    const most = 200 * this.count(a, 80)
    c.population += 5
    if (c.population > most) {
      c.population = most
      c.pool = Math.min((c.pool || 0) + 2, 600 * this.count(a, 109))
    }
    if (!this.has(a, 103, 84)) this.plan(a, 5)
    return null
  }

  mine (a: AlienSettled): void {
    if (!this.world.clock.every(2) || !this.has(a, 88) || !this.powered(a)) return
    this.eat(a, 0, 9, 1)
  }

  shipyard (a: AlienSettled): boolean {
    return this.has(a, 103) && this.has(a, 106) && this.has(a, 87) && this.has(a, 88, 82)
  }

  colonyShip (a: AlienSettled): void {
    const c = a.colony
    c.colonyTimer--
    if (c.colonyTimer > 0) return
    c.colonyTimer = this.p.colonyShipTimerStart
    const target = this.aliens.freeAsteroid(a)
    if (!target) return
    // The pool gives up to 200 (a ship carries at least 50 all the same)
    const taken = Math.min(c.pool || 0, 200)
    if (this.aliens.sendColonists(a, target, 0x42, Math.max(50, taken))) c.pool = (c.pool || 0) - taken
    else {
      c.colonyTimer = 8
      this.aliens.order(a, 0x42, 95)
    }
  }

  /**
   * Missiles near: each colony of theirs one time in four fires a quarter of its store. A fleet near: an intercept.
   * Else one day in five, with a target known and no attack lately: a fleet to a known target, and a quarter of the
   * store at it.
   */
  attack (a: AlienSettled): void {
    const al = this.aliens
    if (al.missileAlarm(a)) {
      if (!al.targets.length) return
      for (const c of al.colonies) if (this.random.next(100) < 25) al.salvoQuarter(c)
      return
    }
    const enemy = al.fleetAlarm(a)
    if (enemy) {
      al.interceptWith(al.fleet(a, 8, 5, 15), enemy, a)
      return
    }
    if (this.random.next(5) !== 0 || !al.targets.length || al.quiet.attack) return
    al.quiet.attack = 14
    const fleet = al.fleet(a, 15, 10, 20)
    if (!fleet) return
    const target = al.targets[this.random.next(al.targets.length)]
    al.attackWith(fleet, target, a)
    al.salvoQuarter(a, target)
  }

  alarm (): void {
    for (const a of this.aliens.colonies) a.colony.nextPlan = 1
  }

  ownWarhead (target: Asteroid, warhead: string): boolean {
    if (warhead !== 'VORTEX' || !target.colony) return false
    target.colony.population = Math.max(0, target.colony.population - 20)
    this.world.flash(target)
    return true
  }

  sensors (a: AlienSettled): number {
    return this.count(a, 101) + this.aliens.census(a).filter((s) => s.code === 0x41).length
  }
}
