// The Tylaran Empire (scenario 4, medium): greedy. Their seismic atomisers gut an asteroid's ore; their thrusters
// steer their asteroid at the player's; their energisers strike the ships over a colony; their warp manipulator turns
// missiles aside; their fleets hop from target to target. They build no missiles.

import { AlienRace } from '../AlienRace.js'

export class Tylaran extends AlienRace {
  powered (a) {
    return this.has(a, 103, 84)
  }

  grow (a) {
    if (!this.has(a, 80) && !this.has(a, 104)) return 'die'
    if (!this.has(a, 80)) {
      this.plan(a, 1, 32)
      if (this.people(a, -1) === 'die') return 'die'
    } else this.people(a, 2, 200 * this.count(a, 80))
    if (!this.powered(a)) this.plan(a, 1, 32)
    if (this.world.clock.every(32)) a.colony.nextPlan = a.movingBase ? 7 : !this.has(a, 102) ? 3 : !this.has(a, 90) ? 4 : 5
    return null
  }

  shipyard (a) {
    return this.powered(a) && this.has(a, 119)
  }

  colonyShip (a) {
    const c = a.colony
    c.colonyTimer--
    if (c.colonyTimer > 0) return
    c.colonyTimer = this.p.colonyShipTimerStart
    if (this.random.next(100) < 5) {
      const free = this.aliens.freeAsteroid(a)
      if (free && this.aliens.sendColonists(a, free, 0x40, 50)) return
    }
    if (!this.crowded(a)) return
    const target = this.aliens.freeAsteroid(a)
    if (target && !this.aliens.sendColonists(a, target, 0x42, 100)) this.aliens.order(a, 0x42, 60)
  }

  attack (a) {
    const al = this.aliens
    const atomisers = this.count(a, 91)
    for (let i = 0; i < atomisers * 8; i++) this.eat(a, 0, 9, 1)
    if (this.has(a, 102) && this.powered(a) && al.targets.length) {
      const target = al.weakestTarget()
      a.engines = true
      const dx = target.x - a.x
      const dy = target.y - a.y
      const angle = Math.atan2(dx, -dy)
      const direction = (Math.round(angle / (Math.PI * 2 / 24)) + 24) % 24
      a.steer(direction, this.world.data.belt.directions[direction], 3)
    }
    if (this.has(a, 116) && this.world.clock.days % 60 === 0) {
      for (const s of al.space.at(a).filter((s) => s.owner === 'player')) al.space.combat.hit(s, 10, true)
    }
    if (al.nearCheck(a)) return
    for (const f of al.space.fleets.of('alien')) {
      if (f.state === 'attack' && f.at !== null && this.world.clock.every(16) && al.targets.length) {
        const target = al.someTarget()
        al.space.fleets.depart(f)
        f.destination = target.slot
      }
    }
    // With a target known, one day in five and no attack lately: a fleet (it retreats only when beaten)
    if (!al.targets.length || this.random.next(5) !== 0 || al.quiet.attack) return
    al.quiet.attack = 14
    const fleet = al.fleet(a, 8, 5, 15, 100)
    if (fleet) al.attackWith(fleet, al.targets[this.random.next(al.targets.length)], a)
  }

  alarm () {
    for (const a of this.aliens.colonies) a.colony.nextPlan = 5
  }

  repels (a) {
    if (!this.has(a, 118) || this.random.next(100) >= 50) return false
    return true
  }
}
