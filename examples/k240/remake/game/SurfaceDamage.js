// What harms an asteroid's surface: hits on the buildings standing on its cells (halved under a screen generator's
// field, a building lost when its armour runs out), the fires napalm starts (burning their building a little at
// each turn of the flames, hellfire's spreading), the vortices that wander the surface, the aliens' crawlers, and the
// virus that eats the ground.

export class SurfaceDamage {
  /**
   * @param {object} options
   * @param {World} options.world
   */
  constructor ({ world }) {
    this.world = world
    /** Things on surfaces: { id, kind: 'fire' | 'vortex' | 'crawler', slot, cell: [r, c], age, spreads, race } */
    this.effects = []
    const m = world.catalogue.military.missileRules
    this.rules = m
    // A fire's flames turn over every 8 passes; a vortex or crawler steps every 4
    this.fireLoop = 8
    this.stepEvery = 4
  }

  get random () {
    return this.world.random
  }

  /** Whether a cell lies in a screen generator's field: a powered generator's 48 neighbouring cells. */
  screened (asteroid, row, column) {
    const colony = asteroid.colony
    if (!colony) return false
    const screens = colony.buildings.filter((b) => b.built && this.isScreen(b.type))
    if (!screens.length || colony.shortfall >= 21) return false
    for (const s of screens) {
      const [r, c] = s.cells[0]
      const dr = Math.abs(row - r)
      const dc = Math.abs(column - c)
      if (dr <= 6 && dc <= 3 && dr + 2 * dc <= 8) return true
    }
    return false
  }

  isScreen (type) {
    const kind = this.world.catalogue.building(type)
    return !!kind && /SCREEN GENERATOR|SHIELD GENERATOR|FORCE FIELD|DEFENCE SHIELD|SHIELD LIMB/.test(kind.name)
  }

  /**
   * A hit on a cell: the building there (if any) loses armour, half under a screen; lost at nought. Answers whether
   * a building was hit.
   */
  hit (asteroid, row, column, damage, byShip = false) {
    if (!asteroid.surface.inside(row, column)) return false
    const id = asteroid.surface.buildings[row][column]
    if (!id || !asteroid.colony) return false
    const b = asteroid.colony.building(id)
    if (!b) return false
    let d = damage
    if (this.screened(asteroid, row, column)) d = Math.max(1, d >> 1)
    b.armour -= d
    if (!byShip) asteroid.colony.damageTaken += d
    if (b.armour <= 0) {
      this.world.happen({ kind: 'explosion', slot: asteroid.slot, cell: [row, column], big: true })
      this.world.buildingLost(asteroid, b)
    } else this.showDamage(asteroid, b)
    return true
  }

  /** The damage picture on a building's cells from its armour left. */
  showDamage (asteroid, b) {
    const kind = this.world.catalogue.building(b.type)
    const full = Math.max(1, kind.armour || 1)
    const level = Math.min(3, Math.max(0, 3 - Math.trunc(b.armour * 4 / full)))
    for (const [r, c] of b.cells) asteroid.surface.damage[r][c] = level
  }

  /** A random cell with a building on it, or null. */
  someBuildingCell (asteroid) {
    const cells = []
    asteroid.surface.buildings.forEach((row, r) => row.forEach((id, c) => { if (id) cells.push([r, c]) }))
    if (!cells.length) return null
    return cells[this.random.next(cells.length)]
  }

  /** A random cell of the asteroid that is not space. */
  someCell (asteroid) {
    const cells = []
    asteroid.surface.tiles.forEach((row, r) => row.forEach((t, c) => { if (t) cells.push([r, c]) }))
    return cells.length ? cells[this.random.next(cells.length)] : null
  }

  /** Napalm on a cell: a hit, and a fire left burning on the building. */
  napalm (asteroid, row, column, spreads = false) {
    const race6 = this.world.raceNumber === 6 && asteroid.owner === 'alien'
    const damage = race6 ? this.rules.napalmDamageRace6 : this.rules.napalmDamage
    if (!this.hit(asteroid, row, column, damage)) return
    if (this.effects.some((e) => e.kind === 'fire' && e.slot === asteroid.slot && e.cell[0] === row && e.cell[1] === column)) return
    this.effects.push({ id: this.world.id(), kind: 'fire', slot: asteroid.slot, cell: [row, column], age: 0, spreads })
  }

  /** A vortex set loose on a cell. */
  vortex (asteroid, row, column) {
    this.effects.push({ id: this.world.id(), kind: 'vortex', slot: asteroid.slot, cell: [row, column], age: 0 })
  }

  /** An alien crawler loose on a cell. */
  crawler (asteroid, row, column) {
    this.effects.push({ id: this.world.id(), kind: 'crawler', slot: asteroid.slot, cell: [row, column], age: 0 })
  }

  /** One of 8 neighbours of a cell on the staggered grid. */
  neighbour (row, column, way) {
    const odd = row % 2
    const steps = [[-2, 0], [-1, odd ? 1 : 0], [0, 1], [1, odd ? 1 : 0], [2, 0], [1, odd ? 0 : -1], [0, -1], [-1, odd ? 0 : -1]]
    const [dr, dc] = steps[way & 7]
    return [row + dr, column + dc]
  }

  /** A pass: the fires burn, the vortices and crawlers wander. */
  pass (watched) {
    const R = this.random
    for (const e of this.effects.slice()) {
      const a = this.world.asteroid(e.slot)
      if (!a) {
        this.remove(e)
        continue
      }
      e.age++
      switch (e.kind) {
        case 'fire': {
          if (e.age % this.fireLoop) break
          const id = a.surface.buildings[e.cell[0]][e.cell[1]]
          if (!id) {
            this.remove(e)
            break
          }
          const race6 = this.world.raceNumber === 6 && a.owner === 'alien'
          this.hit(a, e.cell[0], e.cell[1], race6 ? this.rules.fireDamagePerLoopRace6 : this.rules.fireDamagePerLoop)
          if (e.spreads && R.next(this.rules.hellfireSpreadChance[1]) < this.rules.hellfireSpreadChance[0]) {
            const [r, c] = this.neighbour(e.cell[0], e.cell[1], R.next(8))
            this.napalm(a, r, c, true)
          }
          if (e.age > 400) this.remove(e)
          break
        }
        case 'vortex':
        case 'crawler': {
          if (e.age % this.stepEvery) break
          const v = this.rules.vortex
          const r = R.next(100)
          if (e.kind === 'vortex' && r >= v.splitAt) this.vortex(a, e.cell[0], e.cell[1])
          else if (r >= v.damageFrom) {
            const damage = e.kind === 'crawler' ? 4 : (this.world.raceNumber === 5 && a.owner === 'alien' ? v.damageRace5 : v.damage)
            this.hit(a, e.cell[0], e.cell[1], damage)
          } else if (r >= v.dieFrom) this.remove(e)
          else {
            const next = this.neighbour(e.cell[0], e.cell[1], Math.trunc(r / 6))
            if (!a.surface.isSpace(next[0], next[1])) e.cell = next
          }
          break
        }
      }
    }
  }

  remove (effect) {
    const i = this.effects.indexOf(effect)
    if (i >= 0) this.effects.splice(i, 1)
  }

  /** An asteroid gone: whatever was on it goes too. */
  clear (slot) {
    this.effects = this.effects.filter((e) => e.slot !== slot)
  }

  /** The virus on an asteroid: its cells (as virus tiles) eating outward every 6th day. */
  virusDay () {
    const R = this.random
    for (const a of this.world.belt.asteroids) {
      if (!a.virusCells || !a.virusCells.length || a.stasis) continue
      const spread = []
      for (const [row, column] of a.virusCells) {
        const ways = [[-2, 0], [0, -1], [0, 1], [2, 0]]
        const [dr, dc] = ways[R.next(4)]
        const r = row + dr
        const c = column + dc
        if (a.surface.isSpace(r, c)) continue
        if (a.oreVirus) {
          const ore = R.next(10)
          if (a.deposits[ore] > 0) a.deposits[ore]--
          continue
        }
        this.hit(a, r, c, this.rules.virusDamage)
        spread.push([r, c])
      }
      for (const cell of spread) if (!a.virusCells.some(([r, c]) => r === cell[0] && c === cell[1])) a.virusCells.push(cell)
      a.virusCells = a.virusCells.filter(() => !a.neutralised || R.next(this.rules.neutralisedRevertChance[1]) >= this.rules.neutralisedRevertChance[0])
      if (!a.virusCells.length) {
        a.oreVirus = false
        a.neutralised = false
      }
    }
  }

  save () {
    return { effects: this.effects }
  }

  load (saved) {
    this.effects = saved.effects
  }
}
