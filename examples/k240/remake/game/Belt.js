// The asteroid field of sector K240: 24 places for asteroids drifting across a 320 x 200 sector. Asteroids appear in
// spawn regions along the edges (and inside, when a game starts), drift a step a move along one of 24 directions,
// are held still near a gravity nullifier, and are lost when they leave the sector or strike each other; after a
// loss, up to three new ones drift in. One asteroid moves each turn of the round, 24 turns making a day.

import { Asteroid } from './Asteroid.js'
import { Surface } from './Surface.js'

export class Belt {
  /**
   * @param {object} options
   * @param {object} options.data The belt's tables (belt.json)
   * @param {Random} options.random
   * @param {function} options.lost Told of an asteroid lost: (asteroid, cause 'collision' | 'left')
   */
  constructor ({ data, random, lost = () => {} }) {
    this.data = data
    this.random = random
    this.lost = lost
    /** The 24 places, each an Asteroid or null. */
    this.slots = new Array(data.sector.maxAsteroids).fill(null)
    /** The round's place: the asteroid that moved last. */
    this.cursor = this.slots.length
    /** Whether an asteroid has been lost since arrivals were last drawn. */
    this.losses = false
  }

  get asteroids () {
    return this.slots.filter((a) => a)
  }

  get count () {
    return this.asteroids.length
  }

  /** The asteroid with this name, or undefined. */
  named (name) {
    return this.asteroids.find((a) => a.name === name)
  }

  /** The asteroid in a spawn region's box, or null. */
  inBox ([bx, by, w, h]) {
    return this.asteroids.find((a) => a.x >= bx && a.x < bx + w && a.y >= by && a.y < by + h) || null
  }

  /**
   * An asteroid appears in a spawn region, unless one is in the region's box already (that one is answered). Its
   * place, course, number, name and deposits are drawn in the original's order.
   */
  appear (region) {
    const r = this.data.spawnRegions[region]
    const there = this.inBox(r.box)
    if (there) return there
    const slot = this.slots.indexOf(null)
    if (slot < 0) return null
    const R = this.random
    const sector = this.data.sector
    const x = Math.max(0, Math.min(sector.width - 1, r.point[0] + R.next(16) - 8))
    const y = Math.max(0, Math.min(sector.height - 1, r.point[1] + R.next(16) - 8))
    const direction = r.directions[R.next(8)]
    const speed = this.data.speeds[R.next(16)]
    const used = new Set(this.asteroids.map((a) => a.number))
    let number = R.next(this.slots.length)
    while (used.has(number)) number = number > 0 ? number - 1 : this.slots.length - 1
    const name = this.newName()
    const deposits = this.data.ores.map((o) => (R.next(100) < o.depositChance ? R.next(o.depositHigh - o.depositLow + 1) + o.depositLow : 0))
    const asteroid = new Asteroid({
      slot,
      number,
      name,
      x,
      y,
      direction,
      velocity: this.data.directions[direction],
      speed,
      radiusSquared: this.data.asteroidKinds[number].radiusSquared,
      deposits,
      surface: this.surface(slot)
    })
    this.slots[slot] = asteroid
    return asteroid
  }

  /** "AST:" three letters "-" three digits, drawn at random. */
  newName () {
    const R = this.random
    const letters = [0, 1, 2].map(() => String.fromCharCode(65 + R.next(26))).join('')
    const digits = [0, 1, 2].map(() => String.fromCharCode(48 + R.next(10))).join('')
    return 'AST:' + letters + '-' + digits
  }

  /** The fixed surface of a place in the belt, fresh. */
  surface (slot) {
    const s = this.data.surfaces[slot]
    return new Surface({ tiles: s.tiles, edges: s.edges, interior: s.interior, kinds: this.data.tiles })
  }

  /** An asteroid appears in a random region: inside the sector when a game starts, else along its edges. */
  appearAtRandom (atStart) {
    if (this.count === this.slots.length) return null
    const start = this.data.start
    let region = this.random.next(start.arrivingRegionCount)
    if (atStart) region += start.randomRegionBase
    return this.appear(region)
  }

  /** The whole-number distance between two points, as the original's square root gives it. */
  static distance (x0, y0, x1, y1) {
    let square = (x0 - x1) * (x0 - x1) + (y0 - y1) * (y0 - y1)
    if (square >= 0x10000) square = 0xffff
    if (!square) return 0
    let root = 16
    let last = 0
    for (let i = 0; i < 11; i++) {
      root = (Math.floor(square / root) + root) >> 1
      if (root === last) break
      last = root
    }
    return root
  }

  /** Every nullifier holds its asteroid and each other one within range, but those frozen or under engines. */
  hold () {
    const range = this.data.clock.nullifierRange
    const all = this.asteroids
    for (const a of all) a.held = false
    for (const n of all) {
      if (!n.nullifier) continue
      n.held = true
      for (const a of all) {
        if (a.held || a.stasis || a === n || a.engines) continue
        if (Belt.distance(n.x, n.y, a.x, a.y) < range) a.held = true
      }
    }
  }

  /** An asteroid lost: its place freed, and whoever cares told. */
  remove (asteroid, cause) {
    if (this.slots[asteroid.slot] !== asteroid) return
    this.slots[asteroid.slot] = null
    this.losses = true
    this.lost(asteroid, cause)
  }

  /** Whether an asteroid stands in the sector (lost when it reaches its edge). */
  inSector (a) {
    const s = this.data.sector
    return a.x > s.leftEdge && a.x < s.rightEdge && a.y >= s.topEdge && a.y < s.bottomEdge
  }

  /** An asteroid against every other: closer than their radii allow, both are lost. */
  collide (asteroid) {
    for (const other of this.asteroids) {
      if (other === asteroid) continue
      const square = (other.x - asteroid.x) ** 2 + (other.y - asteroid.y) ** 2
      if (square < asteroid.radiusSquared + other.radiusSquared) {
        this.remove(asteroid, 'collision')
        this.remove(other, 'collision')
        return other
      }
    }
    return null
  }

  /** After a loss: none to three asteroids drift in from the edges. */
  arrivals () {
    this.losses = false
    for (let n = this.random.next(4) - 1; n >= 0; n--) this.appearAtRandom(false)
  }

  /** One turn of the round: the next asteroid moves its speed + 1 steps and is tested against the others. */
  turn () {
    if (this.count === 0) return this.arrivals()
    this.cursor++
    if (this.cursor >= this.slots.length) {
      this.hold()
      this.cursor = 0
    }
    const a = this.slots[this.cursor]
    if (a && !a.stasis) {
      if (!a.stationary) {
        for (let i = 0; i <= a.speed && a.drifting; i++) {
          a.step()
          if (!this.inSector(a)) {
            this.remove(a, 'left')
            break
          }
        }
      }
      if (this.slots[a.slot] === a) this.collide(a)
    }
    if (this.losses) this.arrivals()
  }

  /**
   * The colonies in danger: each of the corporations' asteroids not held by a nullifier with another within range
   * that is not held either (a pair warned once a round). The other asteroid becomes known to the colony's
   * corporation. Answers [{ colony, other }].
   */
  collisionWarnings () {
    const range = this.data.clock.collisionWarningDistance
    const out = []
    const warned = new Set()
    for (const a of this.asteroids) {
      if (a.owner !== 'player' || a.nullifier || a.held) continue
      for (const b of this.asteroids) {
        if (b === a || Belt.distance(b.x, b.y, a.x, a.y) >= range) continue
        if (b.nullifier || b.held || warned.has(b)) continue
        warned.add(a)
        warned.add(b)
        b.learn(a.corporation)
        out.push({ colony: a, other: b })
        break
      }
    }
    return out
  }

  /** Every asteroid on a new course at random (the gravitational vortex): stationary ones start drifting. */
  vortex () {
    for (const a of this.asteroids) {
      const direction = this.random.next(24)
      a.steer(direction, this.data.directions[direction], this.data.speeds[this.random.next(16)])
    }
  }

  save () {
    return { slots: this.slots.map((a) => (a ? a.save() : null)), cursor: this.cursor, losses: this.losses }
  }

  /** The saved places put back, each asteroid made by `asteroid(saved)`. */
  load (saved, asteroid) {
    this.slots = saved.slots.map((a) => (a ? asteroid(a) : null))
    this.cursor = saved.cursor
    this.losses = saved.losses
  }

  /** Frozen asteroids thawing, each by chance. */
  thaw () {
    for (const a of this.asteroids) {
      if (a.stasis && this.random.next(100) < this.data.clock.stasisReleaseChance) a.stasis = false
    }
  }
}
