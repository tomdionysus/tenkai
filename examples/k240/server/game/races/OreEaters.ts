// The Lak'Maj'Traal, the ore-eaters (scenario 2, easy): they strip an asteroid's ores with their drills, their virus
// eats deposits rather than buildings, and their colony ships make for the last free asteroid. Every hundred days a
// salvo by their timer; salvos and intercepts when threatened; fleets now and then.

import { AlienRace } from '../AlienRace.ts'
import type { Growth } from '../AlienRace.ts'
import type { Asteroid } from '../Asteroid.ts'
import type { AlienSettled } from '../types.ts'

export class OreEaters extends AlienRace {
  grow (a: AlienSettled): Growth {
    if (!this.has(a, 80)) return 'die'
    if (!this.has(a, 99)) {
      this.plan(a, 1)
      if (this.people(a, -1) === 'die') return 'die'
    } else if (this.has(a, 88, 93, 82)) this.people(a, 2, 100 * this.count(a, 80))
    if (!this.powered(a)) this.plan(a, 1)
    return null
  }

  mine (a: AlienSettled): void {
    if (!this.powered(a)) return
    const half = this.has(a, 104) ? 1 : 2
    for (let i = Math.trunc(this.count(a, 88) / half) + 1; i > 0; i--) this.eat(a, 0, 4, 2)
    for (let i = Math.trunc(this.count(a, 93) / half) + 1; i > 0; i--) this.eat(a, 5, 9, 1)
  }

  shipyard (a: AlienSettled): boolean {
    return this.has(a, 103) && this.has(a, 87) && this.has(a, 88, 93, 82)
  }

  slots (a: AlienSettled): number {
    const hives = this.aliens.space.at(a).filter((s) => s.owner === 'alien' && s.code === 0x41).length
    return super.slots(a) + (hives >= 2 ? 0 : 2)
  }

  colonyShip (a: AlienSettled): void {
    const c = a.colony
    c.colonyTimer--
    if (c.colonyTimer > 0) return
    c.colonyTimer = this.p.colonyShipTimerStart
    if (!this.has(a, 104) || !this.crowded(a)) return
    const target = this.aliens.freeAsteroid(a, 'last')
    if (!target) return
    if (!this.aliens.sendColonists(a, target, 0x42, 100)) this.aliens.order(a, 0x42, 60)
  }

  /**
   * The timer's salvo every 100 days (and nothing else that day); an asteroid near; missiles near: three times in ten
   * 5 to 14 missiles; a fleet near: an intercept (each colony draws for a salvo that never comes: the original tests
   * the draw for a negative); else one day in five a fleet to a known target, or failing that, with 40 missiles in
   * store, one day in five the stocked salvo.
   */
  attack (a: AlienSettled): void {
    const al = this.aliens
    if (al.colonies.length) {
      al.timerA--
      if (al.timerA <= 0) {
        al.timerA = 100
        al.salvoTable(a, null, 'ORE-EATERS TIMER')
        return
      }
    }
    if (al.nearCheck(a)) return
    if (al.missileAlarm(a)) {
      if (al.targets.length && this.random.next(100) < 30) al.salvoSome(a, null, 5, 10)
      return
    }
    const enemy = al.fleetAlarm(a)
    if (enemy) {
      if (al.targets.length) for (let i = 0; i < al.colonies.length; i++) this.random.next(10)
      al.interceptWith(al.fleet(a, 20, 5, 10, 50), enemy, a)
      return
    }
    if (this.random.next(5) === 0) {
      if (!al.targets.length || al.quiet.attack) return
      al.quiet.attack = 14
      const fleet = al.fleet(a, 25, 10, 20, 80)
      if (fleet) {
        al.attackWith(fleet, al.targets[this.random.next(al.targets.length)], a)
        return
      }
    }
    if (!al.targets.length) return
    const store = a.colony.missiles.reduce((x, y) => x + y, 0)
    if (store >= 40 && this.random.next(5) === 0) al.salvoTable(a, null, 'ORE-EATERS STOCKED')
  }

  alarm (): void {
    const al = this.aliens
    const target = al.targets[0]
    for (const a of al.colonies) {
      a.colony.nextPlan = 2
      if (!target) continue
      const fleet = al.fleet(a, 10, 5, 10)
      if (fleet) al.attackWith(fleet, target, a)
    }
  }

  ownWarhead (target: Asteroid, warhead: string): boolean {
    switch (warhead) {
      case 'VIRUS':
        target.oreVirus = true
        target.virusCells = target.virusCells && target.virusCells.length ? target.virusCells : [[16, 8]]
        return true
      case 'VORTEX':
        if (target.colony) for (const b of target.colony.buildings.slice()) this.aliens.space.surface.hit(target, b.cells[0][0], b.cells[0][1], 14)
        return true
      case 'ANTI-VIRUS':
        if (target.colony) target.colony.buildings.slice().forEach((b, i) => { if (i % 3 === 0) this.aliens.space.surface.hit(target, b.cells[0][0], b.cells[0][1], 120) })
        {
          const ore = this.random.next(4)
          target.deposits[ore] = Math.min(1000, target.deposits[ore] + 100 + this.random.next(200))
        }
        return true
    }
    return false
  }
}
