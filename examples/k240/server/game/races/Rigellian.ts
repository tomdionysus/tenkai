// The Rigellian Confederation (scenario 5, hard): ancient, with very sensitive spy sensors. Every hundred days their
// deep space probes find another of the player's asteroids and a salvo follows; then they may move ships straight
// onto it; random salvos besides, and a salvo whenever the player's missiles come near.

import { AlienRace } from '../AlienRace.ts'
import type { Growth } from '../AlienRace.ts'
import type { Asteroid } from '../Asteroid.ts'
import type { AlienSettled } from '../types.ts'

export class Rigellian extends AlienRace {
  powered (a: AlienSettled): boolean {
    return this.has(a, 103, 84, 81)
  }

  grow (a: AlienSettled): Growth {
    if (!this.has(a, 80) && !this.has(a, 109)) return 'die'
    if (!this.has(a, 117)) {
      this.plan(a, 1)
      if (this.people(a, -2, Infinity, true) === 'die') return 'die'
    } else if (Math.max(0, a.radiation - 3 * this.count(a, 85)) < 5) this.people(a, 2, 100 * (this.count(a, 80) + 2 * this.count(a, 109)))
    if (!this.powered(a)) this.plan(a, 1)
    if (this.has(a, 92)) a.nullifier = true
    return null
  }

  mine (a: AlienSettled): void {
    if (!this.powered(a)) return
    for (let i = this.count(a, 88) + 1; i > 0; i--) this.eat(a, 0, 4, 1)
    for (let i = this.count(a, 93) + 1; i > 0; i--) this.eat(a, 5, 9, 2)
  }

  shipyard (a: AlienSettled): boolean {
    return this.powered(a) && this.has(a, 87) && this.has(a, 88, 93)
  }

  colonyShip (a: AlienSettled): void {
    const c = a.colony
    c.colonyTimer--
    if (c.colonyTimer > 0) return
    c.colonyTimer = this.p.colonyShipTimerStart
    if (!this.crowded(a)) return
    const target = this.aliens.freeAsteroid(a)
    if (target && !this.aliens.sendColonists(a, target, 0x42, 100)) this.aliens.order(a, 0x42, 70)
  }

  attack (a: AlienSettled): void {
    const al = this.aliens
    al.timerA--
    if (al.timerA <= 0) {
      al.timerA = 100
      if (this.has(a, 101)) {
        const hidden = this.world.belt.asteroids.find((p) => p.owner === 'player' && !p.knownToAliens)
        if (hidden) al.found(hidden)
      }
      a.invading = true
      al.salvoTable(a, al.someTarget(), 'RIGELLIAN TIMER')
    }
    al.nearCheck(a)
    if (a.invading && al.timerA < 140 && this.world.clock.every(4)) {
      const target = al.someTarget()
      const ships = al.census(a).filter((s) => s.code !== 0x42)
      if (target && ships.length >= 8) {
        for (let n = this.random.next(4) + 1; n > 0 && ships.length; n--) {
          const s = ships.shift()
          if (!s) break
          s.at = target.slot
          s.cell = al.space.orbitCell(target)
        }
        this.world.tell(target.corporation, { text: 485, asteroid: target.name, speech: 7, quiet: true })
      } else a.invading = false
    }
    al.timerB--
    if (al.timerB <= 0) {
      al.timerB = 80
      if (this.random.next(100) < 30) al.salvoTable(a, al.someTarget(), 'RIGELLIAN RANDOM')
    }
    if (al.missileAlarm(a) && this.random.next(100) < 30) al.salvoTable(a, al.someTarget(), 'RIGELLIAN ALARM')
  }

  regroup (a: AlienSettled): void {
    if (a.nullifier) return
    const others = this.aliens.colonies.filter((c) => c !== a)
    if (!others.length) return
    const to = others.reduce((x, y) => (y.colony.population > x.colony.population ? y : x))
    for (const s of this.aliens.census(a)) {
      s.at = to.slot
      s.cell = this.aliens.space.orbitCell(to)
    }
  }

  ownWarhead (target: Asteroid, warhead: string): boolean {
    switch (warhead) {
      case 'NUCLEAR':
        if (target.colony) for (const b of target.colony.buildings.slice()) this.aliens.space.surface.hit(target, b.cells[0][0], b.cells[0][1], 10)
        target.radiation += 3
        this.world.flash(target)
        return true
      case 'VORTEX':
        if (target.colony) target.colony.population = Math.max(0, target.colony.population - 20)
        target.virus = true
        return true
      case 'ANTI-VIRUS':
        if (target.colony) target.colony.attention = 20 + this.random.next(20)
        return true
    }
    return false
  }
}
