// The Swixarans (scenario 6, hard): their main asteroid hides under a cloak until every cloak generator on their
// other colonies is destroyed; their large ship overheats its engines over a colony until the asteroid breaks;
// they send ghost fleets beside real ones; spotting the player's satellites brings a salvo at the weakest colony.

import { AlienRace } from '../AlienRace.ts'
import type { Growth } from '../AlienRace.ts'
import type { Asteroid } from '../Asteroid.ts'
import type { AlienSettled } from '../types.ts'

export class Swixaran extends AlienRace {
  powered (a: AlienSettled): boolean {
    return this.has(a, 103, 81, 84)
  }

  grow (a: AlienSettled): Growth {
    const c = a.colony
    if (!this.has(a, 80)) {
      this.plan(a, 1)
      if (this.people(a, -8, Infinity, true) === 'die') return 'die'
    }
    if (!this.has(a, 104)) return 'die'
    if (!this.has(a, 117)) {
      if (this.people(a, -2) === 'die') return 'die'
    } else this.people(a, 2, 100 * this.count(a, 80))
    if (!this.powered(a)) this.plan(a, 1)
    if (this.has(a, 92)) {
      a.nullifier = true
      if (!a.main && !a.cloakGenerator && this.has(a, 101) && c.buildings.length >= 16) {
        c.cloakDays = (c.cloakDays || 80) - 1
        if (c.cloakDays <= 0) {
          a.cloakGenerator = true
          this.aliens.space.alienShip(a, 0x4b)
        }
      }
    }
    return null
  }

  shipyard (a: AlienSettled): boolean {
    return this.powered(a) && this.has(a, 87)
  }

  colonyShip (a: AlienSettled): void {
    const c = a.colony
    c.colonyTimer--
    if (c.colonyTimer > 0) return
    c.colonyTimer = this.p.colonyShipTimerStart
    if (!this.has(a, 104)) return
    const target = this.aliens.freeAsteroid(a)
    if (target && !this.aliens.sendColonists(a, target, 0x41, 50)) this.aliens.order(a, 0x41, 20)
  }

  attack (a: AlienSettled): void {
    const al = this.aliens
    if (al.spotted) {
      al.spotted = false
      al.salvoTable(a, al.weakestTarget(), 'SWIXARAN SPOTTED')
      return
    }
    if (al.missileAlarm(a)) {
      if (al.targets.length && this.random.next(100) < 30) al.salvoSome(a, null, 5, 6)
      return
    }
    const enemy = al.fleetAlarm(a)
    if (enemy) {
      if (this.random.next(10) === 0) al.salvoSome(a, null, 1, 8)
      al.interceptWith(al.fleet(a, 8, 3, 8, 50), enemy, a)
      return
    }
    if (this.random.next(5) !== 0 || !al.targets.length || al.quiet.attack) return
    al.quiet.attack = 14
    const target = al.weakestTarget()
    const fleet = al.fleet(a, 15, 8, 14, 70, true)
    if (!fleet) return
    al.attackWith(fleet, target, a)
    const others = al.targets.filter((t) => t !== target)
    if (others.length) {
      const ghost = al.space.fleets.free('alien')
      if (ghost) {
        ghost.ghost = true
        ghost.x = a.x
        ghost.y = a.y
        ghost.at = null
        ghost.home = a.slot
        ghost.destination = others[0].slot
        ghost.state = 'attack'
        ghost.seen = true
      }
    }
  }

  regroup (a: AlienSettled): void {
    super.regroup(a)
  }

  ownWarhead (target: Asteroid, warhead: string): boolean {
    switch (warhead) {
      case 'VORTEX':
        if (target.colony) for (const b of target.colony.buildings.filter((b) => b.type === this.world.catalogue.type('SENSOR ARRAY'))) this.world.buildingLost(target, b)
        return true
      case 'ANTI-VIRUS':
        if (target.colony) target.colony.population = Math.max(0, target.colony.population - 50)
        return true
      case 'STASIS':
        if (target.colony) target.colony.meteors = { left: 5 + this.random.next(5), days: 5 }
        return true
    }
    return false
  }
}
