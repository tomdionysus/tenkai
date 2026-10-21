// What the belt springs on the corporations: every 60 to 200 days one of 24 events drawn at random (a magnetic storm,
// a lost scout, radiation, a find of ore or a poorer survey, failures of plant, a virus, a bribe, a comet, the
// Empire's reinforcements, a meteor shower, prices held, a new transporter, or nothing). An event on a colony is told
// to its corporation, the belt's own (the storm, the flare, the vortex, the comet, the prices) to every one in. Also
// the comet's crossing and the storm's and the meteors' countdowns.

import type { Random } from '../../common/Random.ts'
import type { BeltData, MessageFields, RandomEventRule } from '../../common/types.ts'
import type { Asteroid, ColonyAsteroid } from './Asteroid.ts'
import type { Building } from './Building.ts'
import type { World } from './World.ts'

/** The comet's place crossing the sector. */
export interface Comet {
  x: number
  y: number
}

/** The events' own state as plain data (without the world and its tables). */
export interface RandomEventsSave {
  countdown: number
  forced: number
  protectionPassed: boolean
  storm: number
  cometAt: Comet | null
  meteorDays: number
}

export class RandomEvents {
  declare world: World
  declare clock: BeltData['clock']
  declare table: RandomEventRule[]
  /** Days to the next event; the event that must come next (its number + 1), or 0. */
  declare countdown: number
  declare forced: number
  /** The manual's word asked for at the first event (the remake asks nothing: that event is passed over). */
  declare protectionPassed: boolean
  /** Quarter days the magnetic storm still blinds the ships in deep space. */
  declare storm: number
  /** The comet crossing the sector, or null: { x, y }. */
  declare cometAt: Comet | null
  declare meteorDays: number

  /**
   * @param options
   * @param options.world
   */
  constructor ({ world }: { world: World }) {
    this.world = world
    const clock = world.data.belt.clock
    this.clock = clock
    this.table = world.data.belt.randomEvents
    /** Days to the next event; the event that must come next (its number + 1), or 0. */
    this.countdown = world.data.belt.start.firstEventDays
    this.forced = 1
    /** The manual's word asked for at the first event (the remake asks nothing: that event is passed over). */
    this.protectionPassed = false
    /** Quarter days the magnetic storm still blinds the ships in deep space. */
    this.storm = 0
    /** The comet crossing the sector, or null: { x, y }. */
    this.cometAt = null
    this.meteorDays = 0
  }

  get random (): Random {
    return this.world.random
  }

  /** Each quarter day: the storm abates. */
  quarter (): void {
    if (this.storm > 0) this.storm--
  }

  /** A colony of the corporations' (of those given) drawn at random, or null. */
  someColony (colonies: ColonyAsteroid[] = this.world.colonies): ColonyAsteroid | null {
    if (!colonies.length) return null
    return colonies[this.random.next(colonies.length)]
  }

  /** A corporation in the belt (its seat) drawn at random: with one, the one, no draw. */
  someCorporation (): number {
    const all = this.world.corporations.in
    if (all.length < 2) return all.length ? all[0].seat : 0
    return all[this.random.next(all.length)].seat
  }

  /** The race's first event comes at a fixed time (scenarios 1 and 2: reinforcements after 60 days). */
  firstEvent (number: number, days: number): void {
    this.forced = number + 1
    this.countdown = days
  }

  /**
   * At the half day: the countdown to the next event. When it runs out the next countdown and the event are drawn
   * (no transporter left forces a new one); the first time, the manual's word is asked for instead (the remake asks
   * nothing, but draws as the original does: a short countdown, and the place in the manual) and the event waits.
   */
  day (): void {
    this.countdown--
    if (this.countdown > 0) return
    const world = this.world
    if (world.space && !world.space.hasTransporter()) this.forced = 21
    this.countdown = this.clock.eventDays.low + this.random.next(this.clock.eventDays.range)
    const number = this.forced ? this.forced - 1 : this.random.next(24)
    if (!this.protectionPassed) {
      this.protectionPassed = true
      this.countdown = this.clock.protectionCheckDays.low + this.random.next(this.clock.protectionCheckDays.range)
      this.random.next(RandomEvents.MANUAL_PLACES)
      return
    }
    this.forced = 0
    this.happen(number)
  }

  /** How far across the top of the sector the reinforcements may come from. */
  static get REINFORCEMENT_SPREAD (): number { return 300 }

  /** The places in the manual the authorisation code may ask for (one drawn when it is asked). */
  static get MANUAL_PLACES (): number { return 100 }

  /** An event by its number. */
  happen (number: number): void {
    const world = this.world
    const event = this.table[number]
    const R = this.random
    // An event on a colony told to its corporation, the belt's own to every corporation in it
    const tell = (text: number, asteroid?: Asteroid | null, extra: { speech?: number } = {}) => {
      const message: MessageFields = Object.assign({ text, asteroid: asteroid ? asteroid.name : undefined, speech: extra.speech }, extra)
      if (asteroid) world.tell(asteroid.corporation, message)
      else world.tellAll(message)
    }
    switch (event.name) {
      case 'magneticStorm':
        this.storm = (R.next(80) + 20) * 2
        tell(293, null, { speech: 11 })
        break
      case 'scoutLost': {
        const seat = world.space ? world.space.loseScout() : 0
        if (seat) world.tell(seat, { text: 294, asteroid: undefined, speech: undefined })
        break
      }
      case 'radiationLeak': {
        const a = this.someColony()
        if (!a) break
        a.radiation++
        tell(295, a, { speech: 12 })
        break
      }
      case 'solarFlare':
        for (const a of world.belt.asteroids) a.radiation++
        tell(296, null, { speech: 12 })
        break
      case 'alienAsteroidFound': {
        // The last alien asteroid hidden from any corporation in, made known to each that did not know it
        const corporations = world.corporations.in
        const hidden = world.belt.asteroids.filter((a) => a.owner === 'alien' && corporations.some((c) => !a.knownBy(c.seat)) && !(a.main && world.aliens && world.aliens.cloaked))
        const a = hidden[hidden.length - 1]
        if (!a) break
        for (const c of corporations) {
          if (a.knownBy(c.seat)) continue
          a.learn(c.seat)
          world.tell(c.seat, { text: 297, asteroid: a.name, speech: undefined, amount: world.data.belt.clock.alienDiscoveryBonus, pays: true })
        }
        break
      }
      case 'moreOre': {
        const a = this.someColony()
        if (!a) break
        world.data.belt.oreFound.forEach((most, i) => { a.deposits[i] += R.next(most) })
        tell(298, a)
        break
      }
      case 'lessOre': {
        if (world.colonies.length < 2) break
        const a = this.someColony()!
        world.data.belt.oreFound.forEach((most, i) => { a.deposits[i] = Math.max(0, a.deposits[i] - R.next(most >> 1)) })
        tell(299, a)
        break
      }
      case 'powerplantBurnout':
        this.lose('POWERPLANT', 300)
        break
      case 'engineAnomaly':
        this.lose('ASTEROID ENGINES', 301)
        break
      case 'airLoss': this.empty('air', 302); break
      case 'waterLoss': this.empty('water', 303); break
      case 'powerLoss': this.empty('power', 304); break
      case 'gravitationalVortex':
        world.belt.vortex()
        tell(305)
        break
      case 'virusOutbreak': {
        const a = this.someColony()
        if (!a) break
        if (Math.trunc((a.colony.population + 50) / 100) > a.colony.countOf('MEDICAL CENTRE')) {
          a.virus = true
          tell(306, a)
        }
        break
      }
      case 'bribe': {
        const seat = this.someCorporation()
        world.tell(seat, { text: 309, asteroid: undefined, speech: undefined, amount: (R.next(10) + 1) * 10000, pays: true })
        break
      }
      case 'comet':
        if (!this.cometAt) {
          this.cometAt = { x: world.data.belt.comet.startX, y: world.data.belt.comet.yLow + R.next(world.data.belt.comet.yRange) }
          tell(558)
        }
        break
      case 'reinforcements': {
        // From a point at the top of the sector: 6 to 11 ships of five kinds, each with fittings drawn at random
        const a = this.someColony()
        if (!a || !world.space) break
        tell(331, a, { speech: 17 })
        const from = R.next(RandomEvents.REINFORCEMENT_SPREAD)
        const n = 5 + R.next(6)
        const kinds = ['ASSAULT FIGHTER', 'COMBAT EAGLE', 'SCOUTSHIP', 'DESTRUCTOR', 'TERMINATOR']
        for (let i = 0; i <= n; i++) world.space.reinforce(a, kinds[R.next(kinds.length)], from)
        break
      }
      case 'meteorShower': {
        const a = this.someColony()
        if (!a) break
        a.colony.meteors = { left: 5 + R.next(15), days: 7 }
        tell(332, a, { speech: 16 })
        break
      }
      case 'pricesFixed':
        world.market.holdPrices()
        tell(335)
        break
      case 'newTransporter': {
        // To a corporation without one, when one has none
        const lacking = world.space ? world.corporations.in.filter((c) => !world.space!.hasTransporter(c.seat)).map((c) => c.seat) : []
        const a = this.someColony(lacking.length ? world.colonies.filter((c) => lacking.includes(c.corporation)) : world.colonies)
        if (!a || !world.space) break
        world.space.give(a, 'TRANSPORTER')
        tell(287, a)
        break
      }
    }
  }

  /** A building of a kind on a colony of the corporations' lost, and radiation released. */
  lose (name: string, text: number): void {
    const world = this.world
    const type = world.catalogue.type(name)
    const all: [ColonyAsteroid, Building][] = []
    for (const a of world.colonies) for (const b of a.colony.buildings) if (b.type === type && b.built) all.push([a, b])
    if (!all.length) return
    const [a, b] = all[this.random.next(all.length)]
    world.destroyBuilding(a, b)
    a.radiation++
    world.tell(a.corporation, { text, asteroid: a.name })
  }

  /** A colony's store of air, water or power lost. */
  empty (store: 'air' | 'water' | 'power', text: number): void {
    const a = this.someColony()
    if (!a) return
    a.colony[store].stored = 0
    this.world.tell(a.corporation, { text, asteroid: a.name, speech: 13 })
  }

  /**
   * The comet's move (at the half day and at the new day): one pixel across, striking the first asteroid in its path
   * (both are gone).
   */
  comet (): void {
    const c = this.cometAt
    if (!c) return
    c.x++
    if (c.x > this.world.data.belt.sector.width) {
      this.cometAt = null
      return
    }
    const head = this.world.data.belt.comet.headOffset
    const half = this.world.data.belt.comet.hitHalfHeight
    // The first asteroid in its path is destroyed, and the comet with it
    const a = this.world.belt.asteroids.find((a) => c.x + head === a.x - 8 && Math.abs((c.y - 8) - a.y) < half)
    if (!a) return
    if (a.owner === 'player') this.world.tell(a.corporation, { text: 72, asteroid: a.name })
    this.world.belt.remove(a, 'comet')
    this.cometAt = null
  }

  /** The new day: the meteors falling on a colony warned of them. */
  newDay (): void {
    for (const a of this.world.colonies) {
      const m = a.colony.meteors
      if (!m.left) continue
      if (m.days > 0) {
        m.days--
        continue
      }
      m.days = 5
      m.left--
      if (this.world.space) this.world.space.meteor(a)
    }
  }

  save (): RandomEventsSave {
    const out: Partial<RandomEvents> = Object.assign({}, this)
    delete out.world
    delete out.clock
    delete out.table
    return out as RandomEventsSave
  }

  load (saved: RandomEventsSave): void {
    Object.assign(this, saved)
  }
}
