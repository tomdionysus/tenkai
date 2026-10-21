// The Ax-Zilanth (scenario 3, medium): cunning. Their mass displacement podules teleport an asteroid out of danger
// and away from the edge of space; they answer damage with salvos sized to it, a virus only works on them once, and
// they send a fleet once a colony of theirs has died.

import { AlienRace } from '../AlienRace.ts'
import type { Growth } from '../AlienRace.ts'
import type { AlienSettled } from '../types.ts'

export class AxZilanth extends AlienRace {
  grow (a: AlienSettled): Growth {
    a.engines = false
    if (!this.has(a, 80)) {
      this.aliens.colonyDied = true
      return 'die'
    }
    if (!this.has(a, 117)) {
      this.plan(a, 1)
      if (this.people(a, -1) === 'die') return 'die'
    }
    if (!this.has(a, 99)) {
      if (this.people(a, -3) === 'die') return 'die'
    } else if (this.danger(a) < 5) this.people(a, 1, 100 * this.count(a, 80))
    if (!this.powered(a)) this.plan(a, 1)
    return null
  }

  /** The colony's danger: its radiation less its science podules' care. */
  danger (a: AlienSettled): number {
    return Math.max(0, Math.min(10, a.radiation - 3 * this.count(a, 85)))
  }

  mine (a: AlienSettled): void {
    if (this.has(a, 88) && this.powered(a)) this.eat(a, 0, 9, 2)
  }

  shipyard (a: AlienSettled): boolean {
    return this.has(a, 103) && this.has(a, 106) && this.has(a, 87) && this.has(a, 88, 82)
  }

  colonyShip (a: AlienSettled): void {
    const c = a.colony
    c.colonyTimer--
    if (c.colonyTimer > 0) return
    c.colonyTimer = this.p.colonyShipTimerStart
    if (!this.has(a, 104)) return
    const poor = a.deposits.reduce((x, y) => x + y, 0) < 50
    if (!poor && this.random.next(100) >= 5) return
    const target = this.aliens.freeAsteroid(a, 'richest')
    if (target && !this.aliens.sendColonists(a, target, 0x42, 50)) this.aliens.order(a, 0x42, 95)
  }

  edge (a: AlienSettled): void {
    if (this.has(a, 118)) this.teleport(a)
    else this.regroup(a)
  }

  /** The asteroid moved at once to an empty place of the sector (one of the 40 regions), if there is one. */
  teleport (a: AlienSettled): void {
    const regions = this.world.data.belt.spawnRegions
    const start = this.random.next(regions.length)
    for (let i = 0; i < regions.length; i++) {
      const r = regions[(start + i) % regions.length]
      if (this.world.belt.inBox(r.box)) continue
      a.x = r.box[0] + 20
      a.y = r.box[1] + 20
      for (const m of this.aliens.space.missiles.flying.filter((m) => m.target === a.slot)) {
        this.aliens.space.missiles.drop(m)
        const from = this.world.asteroid(m.from)
        if (from && from.colony) from.colony.missiles[this.world.catalogue.missiles.findIndex((x) => x.name === m.warhead)]++
      }
      for (const f of this.aliens.space.fleets.list) {
        if (f.at === a.slot) {
          f.x = a.x
          f.y = a.y
        }
      }
      return
    }
  }

  attack (a: AlienSettled): void {
    const al = this.aliens
    const clock = this.world.clock
    if (clock.every(16)) {
      const d = a.colony.damageTaken
      a.colony.damageTaken = 0
      const target = al.someTarget()
      if (d >= 220) al.salvoTable(a, target, 'AX-ZILANTH DAMAGE 220')
      else if (d >= 150) al.salvoTable(a, target, 'AX-ZILANTH DAMAGE 150')
      else if (d >= 50) al.salvoTable(a, target, 'AX-ZILANTH DAMAGE 50')
    }
    if (clock.every(8) && this.has(a, 94) && a.colony.missiles[0] > 0 && al.targets.length) al.queue(a, al.targets[0], [[0, 1]])
    if (this.random.next(100) === 0) {
      const c = al.colonies[this.random.next(al.colonies.length)]
      if (c && this.has(c, 118)) this.teleport(c)
    }
    al.nearCheck(a)
    if (al.missileAlarm(a)) {
      if (this.has(a, 94) && al.targets.length) al.queue(a, al.targets[0], [[9, 1 + this.random.next(4)]])
      return
    }
    const enemy = al.fleetAlarm(a)
    if (enemy) {
      al.interceptWith(al.fleet(a, 15, 5, 30, 100), enemy, a)
      return
    }
    if (al.colonyDied && !al.revenge) {
      const fleet = al.fleet(a, 10, 5, 15, 100)
      if (fleet) {
        al.revenge = true
        al.attackWith(fleet, al.someTarget(), a)
      }
    }
  }

  sensors (a: AlienSettled): number {
    return this.count(a, 96) + this.count(a, 119)
  }
}
