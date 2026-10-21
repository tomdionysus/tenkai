// A robot on the deck: one of the fifteen classes (its numbers: turning, speed, weapon, energy, weight) and a kind of
// patrol. Every robot walks the deck's waypoints the same way: at a waypoint it picks the next at random among its
// links, pauses by how many there are, turns on the spot to face it, and walks to it. It is hidden while the droid has
// no line of sight to it. What it does on seeing the droid depends on its kind: most stop and fire (in bursts, or a
// single shot), the smallest turn and walk back the way they came.
//
// A turn's steps follow the original's order exactly, and a change of phase (facing the next waypoint, arriving,
// sighting the droid) carries on in the same turn, as the original's did: the robots' places and draws stay the same.
//
// It looks as its class: a sprite with its shadow, its frame by its heading; some have legs that move as they walk
// (see RobotMaker), a raider materialises and dematerialises, and its end is the explosion's picture.

import { Thing } from './Thing.ts'
import { Head } from './Head.ts'
import { Shot } from './Shot.ts'
import type { HeadKind, HeadRules } from './Head.ts'
import type { Shooter } from './Shot.ts'
import type { Deck } from './Deck.ts'
import type { Voyager } from './Voyager.ts'
import type { RobotClass } from '../../common/RobotClass.ts'
import type { Waypoints } from '../../common/Waypoints.ts'
import type { Geometry } from '../../common/Geometry.ts'
import type { Dice } from './Dice.ts'
import type { MoveBox, Turns } from './types.ts'

/** A robot's kind of patrol. */
export type RobotKind = 'flee' | 'burst' | 'guard' | 'sniper' | 'sentry' | 'heavy' | 'gunHead' | 'walkingGun' | 'emplacement' | 'raider' | 'listedRaider'

/** A phase of a robot's patrol, by the method that plays it. */
export type RobotPhase = 'sentry' | 'onGuard' | 'arrived' | 'stand' | 'go' | 'attack' | 'arriving' | 'leaving' | 'gunning' | 'emplaced' | 'march' | 'frozen'

/** How a robot's legs move (see RobotMaker): the animation they walk by, the recoil, unseen. */
export interface RobotLook {
  legs?: 'always' | 'restart' | 'resume' | 'heavy' | 'march'
  walk?: string
  recoil?: string
  unseen?: boolean
}

/** A kind of patrol's rules (see KINDS). */
interface PatrolRules {
  pauses?: [number | null, number | null]
  pauseLooks?: [boolean, boolean]
  stopsToPause?: boolean
  fixedPause?: boolean
  movesStanding?: boolean
  arc?: number
  range?: number
  walkRange?: number
  pauseRange?: number
  pauseArc?: number
  pauseHears?: boolean
  box: number
  head: HeadKind | null
  waits?: number
  hears?: boolean
  hearsAttacking?: boolean
  hums?: boolean
  onHit?: RobotPhase
}

/** The options of a {@link Robot}. */
export interface RobotOptions {
  form: number
  kind: RobotKind
  cls: RobotClass
  x: number
  y: number
  heading: number
  deck: Deck
  entry: number | null
  look?: RobotLook
}

const CLASS_SIZE = 0x2e // a class's place in the class table, as the player's form names it
const EVEN = 0xfe // the headings robots walk on are even
const NEAR = 3 // a waypoint within this many pixels is stepped onto
const SIGHT_POINT = 20 // where a robot looks from, across and down from its place
const DROID_CENTRE = 8
const SIGHT_TURNS = 3 // a robot looks for the droid one pass in four, by its class
const WAYPOINT_SIZE = 8
const FLEE_EVERY = 8 // a fleeing robot looks ahead every eighth step
// Contacts: a robot's body, the droid's, their weights; shots of either side, their weight above; blasts; the
// droid's transfer probe; an energiser
const ROBOT_BODY = 0x08
const DROID_BODY = 0x10
const BODIES = ROBOT_BODY | DROID_BODY
const WEIGHT = 7
const SHOTS = 0x300
const DROIDS_SHOT = 0x200
const SHOT_WEIGHT = 0xe0
const BLASTS = 0xa000
const DROIDS_BLAST = 0x2000
const ENERGISER = 0x1000
const HEALING = 2
const BLAST_HARM = 0x0f
const QUARTER_TURN = 0x40
const ALIVE = 0x8000 // a robot's energy, with its top bit while it lives
const BY_DROID = 0x2210 // what the droid does (its blast, its shot, its body): ending a robot so pays its class's points
const ENERGY = 0x7fff
const HIT_BY_DROID = 12 // what a pause is chosen by after the droid has shot it
const TRANSFER = 0x400 // the droid's transfer probe
const ROBOTS_SIDE = true
const WEAPON = 0x7fff // a class's weapon (its top bit: fired from its head)
const EMPLACEMENT_DYING = 30 // passes an emplacement stands before it explodes
const HALF_WAY = 0x10 // a heading rounded to one of eight ways
const WAYS = 0xe0
// Its berserk end: careering at random, firing, as a body of no weight, set off early by anything touching it
const BERSERK_KIND = 0x08
const BERSERK_BOX = 152
const BERSERK_WATCH = 0xb3ff
const BERSERK_BOX_WALLS: MoveBox = { left: 3, right: 28, top: 3, bottom: 28 }
// The berserk ends by kind: how many runs, how many passes each, whether the head may fly off
const BERSERK: Partial<Record<RobotKind, [number, number]>> = { burst: [10, 5], guard: [5, 3], sniper: [5, 3], sentry: [5, 3], heavy: [4, 3], raider: [4, 2], listedRaider: [4, 2] }
// A raider coming aboard: what it watches for while it appears (bodies: something there, it goes), its box then, its
// materialising and dematerialising pictures' passes, its turning before it leaves, the way it faces, the chance of
// leaving at a waypoint (none of eight)
const RAIDER_ARRIVING_WATCH = 0x1f
const RAIDER_ARRIVING_BOX = 176
const MATERIALISING = 13
const RAIDER_TURNING = 15
const RAIDER_FACING = 0x40
const RAIDER_LEAVES = 7
// Its picture: a sprite with its shadow, in the robots' band; a raider's materialising picture and its animations
const SHADOWED = 0x40
const DEPTH = 0x10
const RAIDER_PICTURE = 0x16e
const MATERIALISE = 'robotMaterialising'
const DEMATERIALISE = 'robotDematerialising'
const HEAVY_STANDING = 0
const HEAVY_WALKING = 8
// Sounds: a shot that did no harm, one that did; a raider materialising and dematerialising
const SHOT_SOUND = 0x2e
const HURT_SOUND = 0x35
const RAIDER_SOUND = 35
const RAIDER_GONE_SOUND = 65

// The kinds of patrol: how long a robot pauses at a waypoint with no links and with one (random masks, and whether it
// looks while it waits), how it looks for the droid (an arc either side of where its head looks, a range; a wider
// range while walking), its box among the walls, and its head
const KINDS: Record<RobotKind, PatrolRules> = {
  flee: { pauses: [3, 31], pauseLooks: [false, false], arc: 16, range: 100, box: 4, head: null },
  burst: { pauses: [7, 63], pauseLooks: [false, true], stopsToPause: true, arc: 32, range: 90, box: 3, head: 'burst' },
  guard: { pauses: [3, 31], pauseLooks: [true, true], arc: 48, range: 100, walkRange: 150, box: 2, head: 'sweep' },
  sniper: { pauses: [3, 31], pauseLooks: [true, true], arc: 48, range: 120, box: 3, head: 'sweep', waits: 16 },
  sentry: { arc: 48, range: 100, box: 2, head: 'sweep' },
  // The 999: a guard that also hears the droid fire, sees wider and pauses for less
  heavy: { pauses: [3, 15], pauseLooks: [true, true], arc: 64, range: 100, pauseRange: 110, box: 1, head: 'sweep', hears: true, hums: true },
  // The 821: its body only patrols, pausing ten passes at a dead end; its head is the gun
  gunHead: { pauses: [null, 10], fixedPause: true, stopsToPause: true, movesStanding: true, box: 4, head: 'gun' },
  // The 734 and 852: they never stop to aim, firing as they walk while the droid shows
  walkingGun: { pauses: [null, 15], stopsToPause: true, movesStanding: true, box: 4, head: null },
  // The 729: it stands until it sees the droid, walks once to its next waypoint and stays there; its head is the gun
  emplacement: { arc: 32, range: 100, box: 3, head: 'emplacement', onHit: 'frozen' },
  // The 500, a raider come aboard: it hears the droid fire, even while attacking, and at each waypoint it may leave
  raider: { pauses: [3, 15], pauseLooks: [false, true], arc: 32, range: 100, box: 3, head: 'sweep', hears: true, hearsAttacking: true },
  // A raider a deck lists: the same, but it stays, pauses longer, and pausing looks wider and does not listen
  listedRaider: { pauses: [3, 31], pauseLooks: [false, true], pauseArc: 48, pauseHears: false, arc: 32, range: 100, box: 2, head: 'sweep', hears: true, hearsAttacking: true }
}

// The heads by robot: their kind, sweep (aims and passes), how fast they turn, their kind's number (the pass a flying
// head looks on), what they do at the robot's end, and their pictures (a frame base, and the frame from the two
// headings: turned by `add`, shifted down by `shift`)
const HEADS: Record<number, HeadRules> = {
  4: { kind: 'burst', sweep: [[0, Infinity]], rate: 4, engaged: 8, place: 0xb8, atEnd: 'flies', look: { frameBase: 0x3f, add: 8, shift: 4 } }, // 476
  6: { sweep: [[0xe0, 20], [0x20, 20]], rate: 8, place: 0x4448, atEnd: 'flies', look: { frameBase: 0x3f, add: 8, shift: 4 } }, // 683
  9: { sweep: [[0xe0, 20], [0x20, 20]], rate: 8, place: 0x4448, atEnd: 'flies', look: { frameBase: 0x3f, add: 8, shift: 4 } }, // 783
  5: { sweep: [[0, 30], [0xd0, 5], [0x30, 10]], rate: 16, place: 0x5048, atEnd: 'flies', look: { frameBase: 0x5e, add: 8, shift: 4 } }, // 614
  8: { sweep: [[0, 30], [0xd0, 5], [0x30, 10]], rate: 16, place: 0x4248, atEnd: 'flies', look: { frameBase: 0xeb, add: 8, shift: 4 } }, // 742
  14: { sweep: [[0, 30], [0xd0, 5], [0x30, 10]], rate: 16, place: 0x4248, atEnd: 'flies', look: { frameBase: 0xeb, add: 8, shift: 4 } }, // 999
  13: { sweep: [[0, 30], [0xd0, 5], [0x30, 10]], rate: 16, place: 0x5048, atEnd: 'flies', look: { frameBase: 0x153, add: 8, shift: 4 } }, // 500
  12: { kind: 'gun', rate: 16, place: 0x228, sits: 0, look: { frameBase: 0xfb, add: 16, shift: 5, draw: SHADOWED } }, // 821
  7: { kind: 'emplacement', rate: 8, place: 0x142, atEnd: 'explodes', look: { frameBase: 0x3f, add: 8, shift: 4 } } // 729
}

export class Robot extends Thing {
  declare entry: number | null
  declare form: number
  declare kind: RobotKind
  declare rules: PatrolRules
  declare cls: RobotClass
  declare heading: number
  declare aim: number
  declare facing: number
  declare speed: number
  declare vx: number
  declare vy: number
  declare counter: number
  declare deck: Deck
  declare head: Head | null
  declare energy: number
  declare phase: RobotPhase | null
  declare waypoint: number
  declare lastWaypoint: number
  declare links: number
  declare engaged: boolean
  declare screenX: number
  declare screenY: number
  declare legs: RobotLook
  declare turnsFrame: boolean
  // What its patrol and its end come to: armed for a hit, dying, berserk, its head flying off, taken over, its
  // prober and whether it was let go, appearing (a raider), used (a listed raider), its end's player
  declare hitArmed?: boolean
  declare dying?: boolean
  declare berserking?: boolean
  declare headFlies?: boolean
  declare takenOver?: boolean
  declare prober?: Voyager | null
  declare released?: boolean
  declare appearing?: boolean
  declare used?: boolean
  declare handlersOff?: boolean
  declare endedBy?: Voyager | null

  /**
   * @param options
   * @param options.form its class's number in the class table
   * @param options.kind how it patrols and fights (see KINDS)
   * @param options.cls its class
   * @param options.x its place on the deck, in pixels
   * @param options.y
   * @param options.heading its heading (256 a turn)
   * @param options.deck
   * @param options.look how its legs move: { legs, walk, recoil, unseen } (see RobotMaker)
   */
  constructor ({ form, kind, cls, x, y, heading, deck, entry, look = {} }: RobotOptions) {
    super({ x: x << 16, y: y << 16, depth: DEPTH })
    this.entry = entry
    this.form = form
    this.kind = kind
    this.rules = KINDS[kind]
    this.cls = cls
    this.heading = heading
    this.aim = heading
    this.facing = 0
    this.speed = 0
    this.vx = 0
    this.vy = 0
    this.counter = 0
    this.deck = deck
    this.hidden = true
    this.head = null
    // Its energy and the bit that says it lives, set at its first turn (until then, as the original's timer, off)
    this.energy = 0xffff
    this.phase = null
    this.waypoint = 0
    this.lastWaypoint = 0
    /** Its last test's result: the links of the waypoint it reached. */
    this.links = 0
    /** Attacking: its head tracks the droid. */
    this.engaged = false
    this.screenX = 0
    this.screenY = 0
    // Its box among the walls, until the contacts give it its contact box (its moves among the walls then take that)
    const r = this.rules.box
    this.box = { left: r, right: 31 - r, top: r, bottom: 31 - r }
    this.legs = look
    this.onDeck = true
    this.draw = look.unseen ? 0 : SHADOWED
    this.frameBase = kind === 'raider' ? RAIDER_PICTURE : cls.frameBase
    /** Its frame turns with its heading (not while it materialises, or as an explosion). */
    this.turnsFrame = kind !== 'raider'
  }

  /** Its frame by its heading. */
  turned (): void {
    if (this.turnsFrame) this.frameTurn = this.cls.frameFor(this.heading)
  }

  // Its legs at the start of a phase: walking, standing, or attacking
  legsFor (phase: RobotPhase): void {
    const { legs, walk } = this.legs
    switch (legs) {
      case 'restart':
        if (phase === 'go') this.animate(walk!)
        else if (phase === 'arrived' || phase === 'attack') this.holdAnimation()
        break
      case 'resume':
        if (phase === 'go') this.resumeAnimation()
        else if (phase === 'arrived' || phase === 'attack') this.holdAnimation()
        break
      case 'heavy':
        if (phase === 'go') this.holdFrame(HEAVY_WALKING)
        else if (phase === 'arrived' || phase === 'attack') this.holdFrame(HEAVY_STANDING)
        break
      case 'march':
        if (phase === 'march') this.animate(walk!)
        else if (phase === 'frozen') this.holdAnimation()
        break
      default:
    }
  }

  // Its legs as it goes berserk: walking
  berserkLegs (): void {
    const { legs, walk } = this.legs
    switch (legs) {
      case 'restart': this.animate(walk!); break
      case 'resume': this.resumeAnimation(); break
      case 'heavy': this.holdFrame(HEAVY_WALKING); break
      default:
    }
  }

  static get CLASS_SIZE (): number { return CLASS_SIZE }

  static get FIRST_PHASES (): Partial<Record<RobotKind, RobotPhase>> { return { sentry: 'sentry', emplacement: 'emplaced' } }

  /** The kinds that attack when the droid hits them, from their arrival at a waypoint until they attack. */
  static get ARMED_ARRIVING (): RobotKind[] { return ['burst', 'guard', 'heavy', 'raider', 'listedRaider'] }

  /** Where a walking robot's walk goes on from, when it walks into something and turns round. */
  static get TURNED_ROUND (): Partial<Record<RobotPhase, RobotPhase>> { return { go: 'arrived', gunning: 'arrived', march: 'frozen' } }

  /** Its kind number as the original's lists keep it (its class's place), which sets the pass it looks on. */
  get classPlace (): number { return this.form * CLASS_SIZE }

  get waypoints (): Waypoints { return this.deck.waypoints }
  get dice (): Dice { return this.deck.dice }
  get geometry (): Geometry { return this.deck.geometry }

  * life (): Turns {
    if (this.kind === 'raider') return yield * this.comingAboard()
    if (this.legs.walk && this.legs.legs !== 'march') this.animate(this.legs.walk)
    if (this.kind === 'listedRaider') return yield * this.listedRaider()
    if (this.rules.head) {
      this.head = this.deck.things.addAfter(this, new Head({ robot: this, deck: this.deck, ...HEADS[this.form] }))
    }
    this.atWaypoint()
    this.energy = this.cls.energy | ALIVE
    this.watching = this.cls.contactMask
    this.deck.contacts.give(this, this.cls.contactKind | ROBOT_BODY, this.cls.box)
    yield * this.phases(Robot.FIRST_PHASES[this.kind] || 'arrived')
  }

  // A sentry: it turns to face its next waypoint (stepping onto it if it stands there), then stands watching
  * sentry (): Turns<RobotPhase> {
    this.engaged = false
    this.hitArmed = true
    for (;;) {
      if (this.aimAtWaypoint()) {
        if (this.toWaypoint()) continue
        this.setSpeed(0)
        return 'onGuard'
      }
      this.look()
      if (this.sees(this.rules.range!)) return 'attack'
      this.toScreen()
      yield
    }
  }

  // Standing at its post, looking
  * onGuard (): Turns<RobotPhase> {
    for (;;) {
      this.look()
      if (this.sees(this.rules.range!)) return 'attack'
      this.toScreen()
      yield
    }
  }

  // Its phases one after another, from one, until one ends it
  * phases (phase: RobotPhase | void): Turns {
    while (phase) {
      this.phase = phase
      this.legsFor(phase)
      phase = yield * this[phase]()
    }
  }

  /** One turn: its energy gone, it dies (its death comes before anything that touches it). */
  turn (): void {
    if (!(this.energy & ALIVE) && !this.dying) {
      this.energy = (this.energy - 1) & 0xffff
      if (this.energy & 0x8000) {
        this.dying = true
        this.become(this.death())
        const b = this.behaviour as Turns<unknown>
        if (b.next().done && this.behaviour === b) this.end()
        return
      }
    }
    super.turn()
    // Taken over (a raider, which has no waiting for it), it is gone after its turn
    if (this.takenOver) this.end()
  }

  // Its death, by its kind: it explodes at once, or goes berserk first (one in three of some kinds each way)
  * death (): Turns {
    switch (this.kind) {
      case 'raider':
        this.deck.raiderDestroyed(this)
        return yield * this.berserk()
      case 'listedRaider':
        this.deck.done(this.entry!)
        this.deck.raiderDestroyed(this)
        return yield * this.berserk()
      default:
    }
    // A robot a deck lists has its entry (only a raider come aboard has none)
    this.deck.done(this.entry!)
    this.deck.destroyed(this)
    switch (this.kind) {
      case 'flee': case 'gunHead': case 'walkingGun':
        this.ending = true
        return yield * this.deck.explosion(this)
      case 'emplacement':
        // It stands a while first
        this.ending = true
        this.watching = 0
        this.holdAnimation()
        for (let i = 0; i < EMPLACEMENT_DYING; i++) {
          this.look()
          this.toScreen()
          yield
        }
        return yield * this.deck.explosion(this)
      case 'heavy': case 'sentry':
        return yield * this.berserk()
      case 'burst':
        this.headFlies = true
        this.ending = true
        return yield * this.berserk()
      case 'guard': case 'sniper': {
        switch (this.dice.masked(3)) {
          case 0:
            this.ending = true
            return yield * this.deck.explosion(this)
          case 1:
            this.headFlies = true
            this.ending = true
            return yield * this.berserk()
          default:
            return yield * this.berserk()
        }
      }
      default:
        throw new Error('the death of a ' + this.kind + ' robot is not written yet')
    }
  }

  // Careering at random, firing when it can; anything touching it sets it off early; then the explosion
  * berserk (): Turns {
    // The kinds that go berserk have their runs
    const [runs, passes] = BERSERK[this.kind]!
    this.deck.contacts.give(this, BERSERK_KIND, BERSERK_BOX)
    this.watching = BERSERK_WATCH
    this.berserking = true
    this.berserkLegs()
    for (let i = 0; i < runs && this.berserking; i++) {
      this.aim = this.dice.between(0, 255)
      for (let k = 0; k < passes; k++) {
        this.speedUp()
        this.heading = (this.heading & 0xff00) | (this.geometry.stepToward(this.aim, this.heading, this.cls.turn) & 0xff)
        this.facing = this.heading
        this.deck.map.move(this, BERSERK_BOX_WALLS)
        this.look()
        this.fireWhenReady()
        this.toScreen()
        yield
        if (!this.berserking) break
      }
    }
    this.ending = true
    yield * this.deck.explosion(this)
  }

  /**
   * Touched: healed by an energiser, wounded by shots, blasts and heavier bodies; walking into something head on, it
   * steps back and turns round.
   */
  touched (kinds: number): void {
    // Berserk, anything touching it sets it off
    if (this.berserking) {
      this.berserking = false
      return
    }
    // The droid's probe, while the droid has energy and no target: this robot becomes its target (a raider come
    // aboard, which lists nothing, carries on meanwhile)
    const prober = kinds & TRANSFER ? this.deck.creditFor(this) : null
    if (prober && prober.player.energy && !prober.target) {
      prober.target = this
      prober.transferring = true
      this.prober = prober
      if (this.kind === 'raider') return
      this.deck.done(this.entry!)
      this.become(this.targeted())
      return
    }
    // A raider coming aboard, something there: it goes
    if (this.appearing) {
      this.become(this.gone())
      return
    }
    let pause = 0
    let sound = 0
    if (kinds & ENERGISER) this.energy = Math.min(Robot.signed16((this.energy & ENERGY) + HEALING), Robot.signed16(this.cls.energy)) | ALIVE
    if (kinds & SHOTS) {
      sound = SHOT_SOUND
      const d = ((kinds & SHOT_WEIGHT) >> 5) + 3 - (this.contactKind & WEIGHT)
      if (d >= 0) {
        sound = HURT_SOUND
        this.wound((d + 1) << 4, kinds)
      }
      if (kinds & DROIDS_SHOT) {
        const by = this.deck.creditFor(this)
        if (by) by.player.robotHits = by.player.robotHits + 1
        pause = HIT_BY_DROID
      }
    }
    if (kinds & BLASTS && !this.hidden) {
      this.wound(BLAST_HARM, kinds)
      if (kinds & DROIDS_BLAST) pause = HIT_BY_DROID
    }
    if (kinds & BODIES) {
      const d = (kinds & WEIGHT) - (this.contactKind & WEIGHT)
      if (d > 0) this.wound((d + 2) << 1, kinds)
      if (this.speed) {
        const off = ((this.heading - this.contactAngle + QUARTER_TURN) << 24) >> 24
        if (off < 0) {
          this.x = (this.x - this.vx) | 0
          this.y = (this.y - this.vy) | 0
          const w = this.waypoint
          this.waypoint = this.lastWaypoint
          this.lastWaypoint = w
          // Walking, it is as if it had arrived (where its walk ends)
          const next = this.kind === 'raider' && this.phase === 'go' ? 'arriving' : this.phase && Robot.TURNED_ROUND[this.phase]
          if (next) {
            if (sound) this.deck.sound(this, sound)
            this.links = pause
            this.become(this.phases(next))
            return
          }
        }
      }
    }
    if (sound) this.deck.sound(this, sound)
    // Hit by the droid while listening for hits: it attacks
    if (pause === HIT_BY_DROID && this.hitArmed) this.become(this.phases(this.rules.onHit || 'attack'))
  }

  // The droid's target: it stops and shows, until the transfer is decided (won, it is taken over; lost, its energy
  // was taken): then it is destroyed. Broken off (the droid attacked meanwhile), it goes on as it was.
  * targeted (): Turns {
    this.watching = 0
    this.engaged = false
    this.hidden = false
    for (;;) {
      if (this.released) {
        this.released = false
        this.prober = null
        this.deck.undone(this.entry!)
        this.watching = this.cls.contactMask
        return yield * this.phases(Robot.FIRST_PHASES[this.kind] || 'arrived')
      }
      if (this.prober!.target !== this) {
        this.deck.destroyed(this)
        return
      }
      this.toScreen()
      yield
    }
  }

  // Energy lost; at none it is destroyed at its next turn (and when the droid did it, its points are owed)
  wound (amount: number, kinds: number): void {
    if (!(this.energy & ALIVE)) return
    const left = Robot.signed16((this.energy & ENERGY) - amount)
    if (left > 0) {
      this.energy = left | ALIVE
      return
    }
    this.energy = 0
    // Its end put down to a player (its tally), who has its points when the droid's side did it
    this.endedBy = this.deck.creditFor(this)
    if (kinds & BY_DROID && this.endedBy) this.endedBy.player.scoreToAdd = this.endedBy.player.scoreToAdd + this.cls.value
  }

  // At a waypoint: a pause by its links (none, or a dead end), looking about or not
  * arrived (): Turns<RobotPhase> {
    const which = this.links
    const r = this.rules
    if (Robot.ARMED_ARRIVING.includes(this.kind)) this.hitArmed = true
    // The kinds that arrive at waypoints have their pauses
    const pausing = (which === 0 || which === 1) && r.pauses![which] !== null
    // Some stop only where they will pause
    if (pausing || !r.stopsToPause) this.setSpeed(0)
    if (pausing) {
      const passes = (r.fixedPause ? r.pauses![which] : this.dice.masked(r.pauses![which] as number)) as number
      for (let i = 0; i < passes; i++) {
        if (this.rules.waits) {
          this.look()
          if (this.waiting()) {
            if (this.sees(this.rules.range!)) return 'attack'
            this.hitArmed = true
          }
        } else {
          this.look()
          if (r.pauseLooks && r.pauseLooks[which] && ((r.pauseHears !== false && this.hears()) || this.sees((r.pauseRange || r.range)!, null, r.pauseArc || r.arc))) return 'attack'
        }
        this.toScreen()
        yield
      }
    }
    return 'stand'
  }

  // Turning on the spot to face the next waypoint, looking about
  * stand (): Turns<RobotPhase> {
    this.engaged = false
    if (this.kind === 'burst') this.counter = 0
    if (this.kind === 'heavy') this.hitArmed = true
    for (;;) {
      if (this.aimAtWaypoint()) return 'go'
      if (this.kind !== 'flee') this.setSpeed(0)
      if (this.rules.movesStanding) this.deck.map.move(this, this.box as MoveBox)
      this.look()
      if (this.kind !== 'flee' && this.rules.arc) {
        if (this.rules.waits && !this.waiting()) {
          // the counter runs down; it does not look
        } else if (this.hears() || this.sees(this.rules.range!)) return 'attack'
        else if (this.rules.waits) this.hitArmed = true
      }
      this.toScreen()
      yield
    }
  }

  // Walking to the next waypoint
  * go (): Turns<RobotPhase> {
    for (let step = 1; ; step++) {
      if (this.toWaypoint()) return this.kind === 'raider' ? 'arriving' : 'arrived'
      if (this.kind === 'flee') {
        if (step % FLEE_EVERY === 0 && !this.hidden && this.sees(this.rules.range!, this.heading & 0xff)) {
          // It fires (only its sound, as it has no weapon) and runs back
          this.fireFrom(this, this.heading)
          this.turnBack()
          return 'arrived'
        }
      } else if (this.kind === 'walkingGun') {
        if (this.deck.droidThere(this)) return 'gunning'
      } else if (!this.rules.arc) {
        // it only walks
      } else if (this.rules.waits && !this.waiting()) {
        // the counter runs down; it does not look
      } else if (this.hears() || this.sees((this.rules.walkRange || this.rules.range)!)) return 'attack'
      else if (this.rules.waits) this.hitArmed = true
      this.deck.map.move(this, this.box as MoveBox)
      this.look()
      this.toScreen()
      yield
    }
  }

  // Seeing the droid: facing it, firing, by kind
  * attack (): Turns<RobotPhase> {
    this.engaged = true
    this.hitArmed = false
    if (this.kind !== 'sentry') this.setSpeed(0)
    switch (this.kind) {
      case 'sentry':
        // Firing for 15 passes; then while it still sees the droid, 15 passes cooling and 15 firing in turn
        for (;;) {
          for (let i = 0; i < 15; i++) { this.look(); this.faceDroid(); this.fireWhenReady(); this.toScreen(); yield }
          if (!this.sees(this.rules.range!)) return 'sentry'
          this.counter = 0
          for (let i = 0; i < 15; i++) { this.look(); this.faceDroid(); this.toScreen(); yield }
          if (!this.sees(this.rules.range!)) return 'sentry'
        }
      case 'burst':
        for (let i = 0; i < 10; i++) { this.look(); this.faceDroid(); this.toScreen(); yield }
        do {
          for (let i = 0; i < 5; i++) { this.look(); this.faceDroid(); this.fireWhenReady(); this.toScreen(); yield }
        } while (this.sees(this.rules.range!))
        return 'stand'
      case 'guard': case 'heavy': case 'raider': case 'listedRaider': {
        // Firing for 10 passes and 15; then while it still sees the droid (raiders: or hears it fire), 15 passes
        // cooling and 15 firing in turn
        const still = (): boolean => (this.rules.hearsAttacking && this.hears()) || this.sees(this.rules.range!)
        for (let i = 0; i < 25; i++) { this.look(); this.faceDroid(); this.fireWhenReady(); this.toScreen(); yield }
        for (;;) {
          if (!still()) return 'stand'
          if (this.kind !== 'heavy') this.counter = 0
          for (let i = 0; i < 15; i++) { this.look(); this.faceDroid(); this.toScreen(); yield }
          if (!still()) return 'stand'
          for (let i = 0; i < 15; i++) { this.look(); this.faceDroid(); this.fireWhenReady(); this.toScreen(); yield }
        }
      }
      case 'sniper':
        for (let i = 0; i < 7; i++) { this.look(); this.faceDroid(); this.toScreen(); yield }
        this.look(); this.faceDroid(); this.fire(); this.toScreen()
        yield
        for (let i = 0; i < 4; i++) { this.look(); this.waiting(); this.toScreen(); yield }
        return 'stand'
      default:
        return 'stand'
    }
  }

  // A raider coming aboard: there a pass, watching for bodies (something there, it goes); then appearing, a robot but
  // unharmed meanwhile; then its head, and it patrols from the waypoint it stands on
  * comingAboard (): Turns {
    this.deck.raiders = this.deck.raiders + 1
    this.deck.contacts.give(this, 0, RAIDER_ARRIVING_BOX)
    this.watching = RAIDER_ARRIVING_WATCH
    this.appearing = true
    yield
    this.appearing = false
    this.becomeRobot()
    this.watching = 0
    this.deck.sound(this, RAIDER_SOUND)
    this.animate(MATERIALISE)
    for (let i = 0; i < MATERIALISING; i++) {
      this.look()
      this.toScreen()
      yield
    }
    this.head = this.deck.things.addAfter(this, new Head({ robot: this, deck: this.deck, ...HEADS[this.form] }))
    this.animate(this.legs.walk!, this.cls.frameBase)
    this.turnsFrame = true
    this.becomeRobot()
    this.atWaypoint()
    this.turnToAim()
    yield * this.phases('arrived')
  }

  // A raider a deck lists: there a pass with its head, watching for bodies (something there, it is used up and
  // goes); then come aboard, patrolling from the waypoint it stands on
  * listedRaider (): Turns {
    this.head = this.deck.things.addAfter(this, new Head({ robot: this, deck: this.deck, ...HEADS[this.form] }))
    this.deck.contacts.give(this, 0, RAIDER_ARRIVING_BOX)
    this.watching = RAIDER_ARRIVING_WATCH
    this.appearing = true
    this.used = true
    yield
    this.appearing = false
    this.deck.raiders = this.deck.raiders + 1
    this.atWaypoint()
    this.becomeRobot()
    yield * this.phases('arrived')
  }

  // Its energy full, its body's contact kind and what it watches for
  becomeRobot (): void {
    this.energy = this.cls.energy | ALIVE
    this.watching = this.cls.contactMask
    this.deck.contacts.give(this, this.cls.contactKind | ROBOT_BODY, this.cls.box)
  }

  // Something there as it came aboard: gone (a listed raider used up)
  * gone (): Turns {
    if (this.used) this.deck.done(this.entry!)
    else this.deck.raiders = this.deck.raiders - 1
  }

  // A raider at a waypoint: one time in eight it leaves; else it pauses (or not) by the draw
  * arriving (): Turns<RobotPhase> {
    const r = this.dice.next() & RAIDER_LEAVES
    if (r === 0) return 'leaving'
    this.links = r
    return 'arrived'
  }

  // A raider leaving: turning to face the way raiders face, then vanishing; its head goes at once
  * leaving (): Turns<RobotPhase | void> {
    this.handlersOff = true
    this.hitArmed = false
    this.engaged = false
    this.aim = RAIDER_FACING
    this.speed = 0
    this.holdAnimation()
    for (let i = 0; i < RAIDER_TURNING; i++) {
      this.turnToAim()
      this.toScreen()
      yield
    }
    this.watching = 0
    this.ending = true
    this.turnsFrame = false
    this.deck.sound(this, RAIDER_GONE_SOUND)
    this.animate(DEMATERIALISE, RAIDER_PICTURE)
    for (let i = 0; i < MATERIALISING; i++) {
      this.toScreen()
      yield
    }
    this.deck.raiders = this.deck.raiders - 1
  }

  // Its heading turned toward its aim by its class's turn (its facing follows)
  turnToAim (): void {
    const h = this.geometry.stepToward(this.aim, this.heading, this.cls.turn) & 0xff
    this.heading = (this.heading & 0xff00) | h
    this.facing = this.heading
  }

  // A walking gun with the droid in sight: walking on, firing whenever it can while the droid shows
  * gunning (): Turns<RobotPhase> {
    for (;;) {
      if (this.toWaypoint()) return 'arrived'
      this.deck.map.move(this, this.box as MoveBox)
      this.look()
      if (this.waiting()) {
        if (!this.deck.droidThere(this)) {
          this.toScreen()
          yield
          return 'go'
        }
        this.fire()
      }
      this.toScreen()
      yield
    }
  }

  // An emplacement standing, until it sees the droid
  * emplaced (): Turns<RobotPhase> {
    this.hitArmed = true
    for (;;) {
      this.look()
      if (this.sees(this.rules.range!)) return 'march'
      this.toScreen()
      yield
    }
  }

  // Walking once to its next waypoint
  * march (): Turns<RobotPhase> {
    for (;;) {
      if (this.toWaypoint()) return 'frozen'
      this.deck.map.move(this, this.box as MoveBox)
      this.look()
      this.toScreen()
      yield
    }
  }

  // Standing there for good
  * frozen (): Turns<RobotPhase> {
    this.setSpeed(0)
    for (;;) {
      this.look()
      this.toScreen()
      yield
    }
  }

  // The waypoint under the robot, if it stands on one: the next chosen from its links
  atWaypoint (): void {
    const here = ((this.px >>> 3) | (this.py << 5)) & 0xffff
    const list = this.waypoints
    for (let at = 0; ; at += WAYPOINT_SIZE) {
      const w = list.place(at)
      if (here < w) continue
      if (here > w) return
      this.waypoint = at
      this.chooseNext(at)
      return
    }
  }

  // The next waypoint from those linked to this one, at random, not straight back if a second draw helps
  chooseNext (at: number): void {
    const list = this.waypoints
    this.lastWaypoint = at
    const count = list.links(at)
    this.links = count
    const pick = (): number => list.link(at, this.dice.below(count)) & 0xffff
    let next = pick()
    if (next === this.waypoint) next = pick()
    this.waypoint = next
  }

  // Turning toward the next waypoint by the class's turn; true once facing it
  aimAtWaypoint (): boolean {
    const w = this.waypoint
    const dy = this.waypoints.y(w) - this.py
    const dx = this.waypoints.rawX(w) - this.px
    const aim = (this.geometry.angleTo(dx, dy) + 1) & EVEN
    this.aim = aim
    const h = this.geometry.stepToward(aim, this.heading, this.cls.turn) & 0xff
    this.heading = (this.heading & 0xff00) | h
    this.facing = this.heading
    return h === (aim & 0xff)
  }

  // Walking toward the next waypoint: onto it when near, else turning to it and speeding up; true on it (the next
  // chosen)
  toWaypoint (): boolean {
    const w = this.waypoint
    const dy = Robot.signed16(this.waypoints.y(w) - this.py)
    const dx = Robot.signed16(this.waypoints.rawX(w) - this.px)
    if (dx === 0 && dy === 0) {
      this.chooseNext(this.waypoint)
      return true
    }
    if (dy <= NEAR && dy >= -NEAR && dx <= NEAR && dx >= -NEAR) {
      this.vx = ((dx & 0xffff) << 16) | 0
      this.vy = ((dy & 0xffff) << 16) | 0
      return false
    }
    const turn = this.geometry.turnTo(this.heading, this.cls.turn, dx, dy)
    this.heading = (((turn + this.heading) & 0xff) + 1) & EVEN
    this.speedUp()
    return false
  }

  // Back the way it came
  turnBack (): void {
    const w = this.waypoint
    this.waypoint = this.lastWaypoint
    this.lastWaypoint = w
    this.links = 2
  }

  speedUp (): void {
    let s = Robot.signed16(this.speed + this.cls.speedUp)
    const top = Robot.signed16(this.cls.topSpeed)
    if (s > top) s = top
    this.setSpeed(s)
  }

  setSpeed (s: number): void {
    this.speed = s & 0xffff
    const [vx, vy] = this.geometry.velocity(this.speed, this.heading)
    this.vx = vx
    this.vy = vy
  }

  // Turning toward the droid by the class's turn (its facing follows)
  faceDroid (): void {
    const droid = this.deck.droidFor(this)
    if (!droid) return
    const dx = Robot.signed16(droid.px - this.px - DROID_CENTRE)
    const dy = Robot.signed16(droid.py - this.py - DROID_CENTRE)
    const turn = this.geometry.turnTo(this.heading, this.cls.turn, dx, dy)
    this.heading = (this.heading & 0xff00) | ((this.heading + turn) & 0xff)
    this.facing = this.heading
  }

  // A shot when its counter allows (it counts down a pass at a time)
  fireWhenReady (): void {
    if (this.waiting()) this.fire()
  }

  // The counter run down a pass: true once it is out (and the robot shows)
  waiting (): boolean {
    const n = Robot.signed16(this.counter)
    if (n > 0) this.counter = n - 1
    return n === 0 && !this.hidden
  }

  // A shot of its class's weapon along its heading (the 999 recoils)
  fire (): void {
    this.fireFrom(this, this.heading)
    if (this.legs.recoil) this.animate(this.legs.recoil)
  }

  /**
   * A shot of its class's weapon from a shooter (the robot, or its head), along `heading`, from the class's muzzle for
   * that way, moving on with the robot; the shooter's counter set to the class's delay.
   */
  fireFrom (shooter: Robot | Head, heading: number): void {
    const cls = this.cls
    const weapon = cls.weapon
    if (weapon) {
      const direction = ((heading + HALF_WAY) & WAYS) >>> 3
      const [across, down] = this.deck.weapons.place(cls.shotPlaces, direction)
      this.deck.things.addAfter(shooter, new Shot({
        weapon: weapon & WEAPON,
        direction: direction >>> 2,
        shooter,
        robots: ROBOTS_SIDE,
        deck: this.deck,
        x: (((across + shooter.px) & 0xffff) << 16) | 0,
        y: (((down + shooter.py) & 0xffff) << 16) | 0,
        vx: this.vx,
        vy: this.vy,
        heading,
        aim: (heading & 0xff00) | ((heading + cls.aimOffset) & 0xff)
      }))
      shooter.counter = cls.fireDelay
    }
    if (cls.fireSound) this.deck.sound(shooter, cls.fireSound)
  }

  /**
   * Its line of sight to the droid, a pass in four: hidden while a wall or a closed door is between them, or while it
   * is far above or below the screen.
   */
  look (): void {
    if ((this.deck.clock.value & SIGHT_TURNS) === ((this.classPlace >> 5) & SIGHT_TURNS)) this.deck.sight(this, SIGHT_POINT)
    if (this.rules.hums && !this.berserking && !this.dying) this.deck.nearSound(this)
  }

  /**
   * Whether it sees the droid: showing, and the droid within `range` and within `arc` of where it looks (where its
   * head looks, or `facing` given).
   */
  sees (range: number, facing: number | null = null, arc = this.rules.arc): boolean {
    if (this.hidden) return false
    let looking = facing
    if (looking === null) {
      if (!this.head) return false
      looking = (this.heading + this.head.heading) & 0xff
    }
    // The kinds that look have an arc
    return this.deck.inSights(this, looking, arc!, range)
  }

  // Whether it hears the droid fire (it shows, and has a head)
  hears (): boolean | undefined {
    return this.rules.hears && this.deck.shotFired && !this.hidden && !!this.head
  }

  // Its place on the screen, from the view
  toScreen (): void {
    this.screenX = this.px
    this.screenY = this.deck.screenY(this.py)
  }

  static signed16 (v: number): number { return (v << 16) >> 16 }
}
