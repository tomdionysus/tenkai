// The Influence Device: a player's droid on a deck. Arriving other than by lift it waits, then materialises in a
// fan of sparks; then it is the 001, steered by its player. While its player is away at a screen (a lift's ride, a
// console, the transfer game) it stands where it is, and the deck goes on about it.

import { Thing } from './Thing.ts'
import { Spark } from './Spark.ts'
import { Probe } from './Probe.ts'
import { Particle } from './Particle.ts'
import { Shot } from './Shot.ts'
import { FormBody } from './FormBody.ts'
import type { Deck } from './Deck.ts'
import type { Voyager } from './Voyager.ts'
import type { Things } from './Things.ts'
import type { Dice } from './Dice.ts'
import type { Player } from '../../common/Player.ts'
import type { RobotClass } from '../../common/RobotClass.ts'
import type { Controls } from './Stick.ts'
import type { Robot } from './Robot.ts'
import type { MoveBox, Turns } from './types.ts'

/** How a droid came onto its deck. */
type Arrival = 'materialising' | 'liftAs001' | 'liftInForm'

const HIDDEN_PASSES = 17 // before it materialises
const SPARKS = 9
const SPARK_SPREAD = 28
const MATERIALISE_PASSES = 18 // its materialising picture's frames
const SETTLING_PASSES = 17 // as the 001, before fire can begin its play
const WAITING_PASSES = 51 // then until fire is pressed, at most
const BOX: MoveBox = { left: 0, right: 15, top: 0, bottom: 15 } // the 001 among the walls
const FORM_BOX: MoveBox = { left: -5, right: 20, top: -5, bottom: 20 } // a robot's form among the walls
const FORM_CONTACT_BOX = 40
const CLASS_SIZE = 0x2e
// Flying to the robot it won: turning toward it at most this much a pass, at this speed, onto it within 2 pixels
const TARGET_TURN = 0x10
const FLY_SPEED = 1024
const NEAR_TARGET = 2
const CENTRE = 8
const WEAPON_DIRECT = 0x8000 // a form's weapon it fires itself (else its body's turret does)
const WEAPON = 0x7fff
const SCREEN_DOWN = 8
const VIEW_FROM = 78 // the view follows it while its screen line is outside these
const VIEW_TO = 114
const HALF_TURN = 0x80
const ALERT_EVERY = 0xf // the alert falls a point every 16 passes
// Contacts: its body (with its weight), robots' bodies, robots' shots (their weight above), blasts, an energiser
const DROID_BODY = 0x10
const WEIGHT = 7
const ROBOT_BODY = 0x08
const ROBOTS_SHOT = 0x100
const SHOT_WEIGHT = 0xe0
const BLAST = 0x8000
const ENERGISER = 0x1000
const TOUCH_HARM = 5
const CONTACT_BOX = 32
const TRANSFER_MODE = 0x4000 // its contact kind while fire is held with the stick still
const HOLD_TO_TRANSFER = 7 // passes of fire held still
// Its end: an explosion that is a droid's shot to what it touches (weight 3, then 2), particles, then gone a while
const DEATH_BLAST = 0x260
const DEATH_SMOKE = 0x240
const DEATH_BOX = 152
const SMOKE_BOX = 144
const DEATH_SHIFT = 8 // the explosion's picture centred on it
const EXPLOSION_PASSES = 18
const PARTICLE_PASSES = 4
const GONE_PASSES = 17
// Transmitted off a cleared ship: its going picture's passes, then its sparks'
const GOING_PASSES = 15
const SPARKING_PASSES = 17
const HALF_WAY = 0x10 // a heading rounded to one of eight ways
const WAYS = 0xe0
const HELD_BIT = 0x8000 // an animation's wait: held
// Sounds: materialising (on two channels), its end, transmitted, the alarm; a shot that did no harm, one that did, a
// bump
const MATERIALISE_SOUNDS = 0x230023
const DEATH_SOUND = 48
const TRANSMITTED_SOUND = 65
const ALARM_SOUND = 0x24
const SHOT_SOUND = 0x2e
const HURT_SOUND = 0x34
const BUMP_SOUND = 0x36
// Its pictures: the 001 with its shadow (in a form, the plain sprite under its body), its depth, its frames; its
// animations by name
const SHADOWED = 0x40
const SPRITE = 4
const DEPTH = 0x18
const PICTURE = 0x2e
const EXPLOSION_PICTURE = 0xa4
const LOOKS = {
  materialising: 'droidMaterialising',
  idle: 'droidIdle',
  shrinking: 'droidShrinking', // into a form, or off a lift
  flying: 'droidFlying',
  formLost: 'droidFormLost',
  dematerialising: 'droidDematerialising',
  exploding: 'droidExploding'
}

export class Droid extends Thing {
  declare deck: Deck
  declare voyager: Voyager
  declare body: FormBody | null
  declare probe: Probe | null
  declare speed: number
  declare counter: number
  declare timedOut: boolean
  declare vx: number
  declare vy: number
  declare screenY: number
  declare player: Player
  declare things: Things
  declare dice: Dice
  declare facing: number
  declare heading: number
  declare aim: number
  declare present: boolean
  /** Its form's body to fire its turret at its next turn. */
  declare turretFires?: boolean
  /** Transmitted off a cleared ship: its energy no longer matters. */
  declare leavingShip?: boolean

  /**
   * @param options
   * @param options.deck
   * @param options.voyager its player
   * @param options.things
   * @param options.dice
   */
  constructor ({ deck, voyager, things, dice }: { deck: Deck, voyager: Voyager, things: Things, dice: Dice }) {
    super({ depth: DEPTH })
    this.deck = deck
    this.voyager = voyager
    this.onDeck = true
    this.draw = SHADOWED
    this.frameBase = PICTURE
    this.body = null
    this.probe = null
    this.speed = 0
    this.counter = 0
    /** Its energy gone: it ends (or loses its form) at its next turn, before anything touching it. */
    this.timedOut = false
    this.kept = true
    this.vx = 0
    this.vy = 0
    this.screenY = 0
    this.player = voyager.player
    this.things = things
    this.dice = dice
    this.facing = 0
    this.heading = 0
    this.aim = 0
    this.hidden = true
    /** On the deck (from its first turn; robots look for it from then). */
    this.present = false
  }

  * life (): Turns {
    this.present = true
    const came = this.arrive()
    switch (came) {
      case 'materialising':
        yield * this.wait(HIDDEN_PASSES)
        this.fan()
        this.hidden = false
        this.deck.contacts.give(this, DROID_BODY | WEIGHT, CONTACT_BOX)
        this.deck.soundsOn(MATERIALISE_SOUNDS)
        this.animate(LOOKS.materialising)
        yield * this.wait(MATERIALISE_PASSES)
        yield * this.become001()
        break
      case 'liftInForm':
        this.hidden = false
        return yield * this.inForm()
      default:
        this.hidden = false
        this.animate(LOOKS.shrinking)
        break
    }
    yield * this.play()
  }

  // Materialised as the 001: its energy full, a while settling, then until fire is pressed
  * become001 (): Turns {
    this.draw = SHADOWED
    this.player.form = 0
    this.player.maxEnergy = this.cls.energy
    this.player.energy = this.cls.energy
    this.contactsOfForm(WEIGHT)
    for (let i = 0; i < SETTLING_PASSES; i++) {
      this.steer()
      this.moveAndFollow()
      yield
    }
    for (let i = 0; i < WAITING_PASSES; i++) {
      if (this.stick.pressed) break
      this.steer()
      this.moveAndFollow()
      yield
    }
    this.animate(LOOKS.idle)
  }

  // Its play: steered, moving among the walls, the view following it
  * play (): Turns {
    this.contactsOfForm(0)
    for (;;) {
      this.drain()
      if (this.voyager.target) {
        // The probe touched a robot: its player to the transfer game, then onto the robot, or the end
        yield * this.awayForTransfer()
        if (this.voyager.disengaged) {
          // Broken off: playing on
          this.voyager.disengaged = false
          continue
        }
        if (!this.voyager.target) return yield * this.die()
        return yield * this.fly()
      }
      if (this.voyager.shipCleared) return yield * this.transmitted()
      this.steer()
      this.moveAndFollow()
      if (this.waiting()) this.fire()
      yield
    }
  }

  // Its player off to the transfer game: standing where it is until the game is decided
  * awayForTransfer (): Turns {
    this.voyager.leaving = true
    this.setSpeed(0)
    do yield
    while (this.voyager.leaving || this.voyager.away)
  }

  // The transfer won: flying to the robot, taking it over, then playing on in its form
  * fly (): Turns {
    const deck = this.deck
    this.watching = 0
    deck.contacts.give(this, 0, CONTACT_BOX)
    this.animate(LOOKS.flying)
    let there = false
    for (let i = 0; i < 8 && !there; i++) there = this.toTarget()
    if (!there) {
      this.setSpeed(FLY_SPEED)
      while (!there) {
        for (let i = 0; i < 2 && !there; i++) {
          there = this.toTarget()
          if (!there) {
            this.x = (this.x + this.vx) | 0
            this.y = (this.y + this.vy) | 0
          }
        }
        if (there) break
        this.toScreen()
        yield
      }
    }
    this.setSpeed(0)
    // Flying to the robot it won
    this.takeOver(this.voyager.target as Robot)
    yield * this.inForm()
  }

  // Turned toward the target (and moved onto it when within 2 pixels: true)
  toTarget (): boolean {
    const t = this.voyager.target as Robot
    let dx = (t.x - this.x) | 0
    let dy = (t.y - this.y) | 0
    const wx = Droid.signed16((dx >> 16) + CENTRE)
    const wy = Droid.signed16((dy >> 16) + CENTRE)
    if (wx < NEAR_TARGET && wx >= -NEAR_TARGET && wy < NEAR_TARGET && wy >= -NEAR_TARGET) {
      dx = (((wx & 0xffff) << 16) | (dx & 0xffff)) | 0
      dy = (((wy & 0xffff) << 16) | (dy & 0xffff)) | 0
      this.y = (this.y + dy) | 0
      this.x = (this.x + dx) | 0
      return true
    }
    const turn = this.deck.geometry.turnTo(this.heading, TARGET_TURN, wx, wy)
    this.heading = (this.heading & 0xff00) | ((this.heading + turn) & 0xff)
    this.setSpeed(this.speed)
    return false
  }

  // The robot's class, energy, place and heading taken; the robot gone
  takeOver (t: Robot): void {
    const p = this.player
    const cls = t.cls
    p.form = t.form * CLASS_SIZE
    p.maxEnergy = cls.energy
    p.energy = t.energy & 0x7fff
    this.x = (t.x + (CENTRE << 16)) | 0
    this.y = (t.y + (CENTRE << 16)) | 0
    this.heading = t.heading
    this.aim = t.heading
    this.facing = t.heading
    p.scoreToAdd = p.scoreToAdd + (cls.value >>> 1)
    p.transfers = p.transfers + 1
    // The robot ends, its head with it
    t.ending = true
    t.takenOver = true
    this.voyager.target = null
  }

  // Its form lost (its energy gone): its body explodes, and it is the 001 again
  * formLost (): Turns {
    this.loseBody()
    this.animate(LOOKS.formLost)
    yield * this.as001()
  }

  // Its body set to explode, and gone from it
  loseBody (): void {
    this.ending = true
    this.body = null
  }

  // The 001 again: shown, settling, then playing
  * as001 (): Turns {
    this.hidden = false
    yield * this.become001()
    yield * this.play()
  }

  // Playing in a robot's form: its body over the droid, a wider box among the walls. A transfer decided, its body
  // explodes (the original's explodes as the transfer begins): won, it takes the new form; lost, it is the 001 again.
  // Broken off, it plays on in its form unharmed
  * inForm (): Turns {
    this.draw = SPRITE
    this.animate(LOOKS.shrinking)
    this.watching = this.cls.contactMask
    this.stick.fireHeldStill = 0
    this.deck.contacts.give(this, DROID_BODY | this.cls.contactKind, FORM_CONTACT_BOX)
    this.body = this.things.addAfter(this, new FormBody({ droid: this, deck: this.deck, form: this.player.form / CLASS_SIZE }))
    for (;;) {
      this.drain()
      if (this.voyager.target) {
        yield * this.awayForTransfer()
        if (this.voyager.disengaged) {
          this.voyager.disengaged = false
          continue
        }
        this.loseBody()
        if (!this.voyager.target) {
          this.animate(LOOKS.formLost)
          return yield * this.as001()
        }
        return yield * this.fly()
      }
      if (this.voyager.shipCleared) {
        this.loseBody()
        return yield * this.transmitted()
      }
      this.steer()
      this.moveAndFollow(FORM_BOX)
      if (this.waiting()) this.fire()
      yield
    }
  }

  // Its firing counter run down a pass: true once it is out (and the droid shows)
  waiting (): boolean {
    const n = (this.counter << 16) >> 16
    if (n > 0) this.counter = n - 1
    return n === 0 && !this.hidden
  }

  /** Firing, while fire is held (not in transfer mode): the 001's shot along its aim, the stick held. */
  fire (): void {
    if (!this.stick.fireHeld || (this.contactKind & TRANSFER_MODE)) return
    // The 001's shot, or a form's own (its turret's, when it has one, is fired by its body)
    const base = this.deck.classOf(0)
    let cls = base
    let weapon = base.weapon
    if (this.player.form !== 0) {
      const own = this.cls.weapon
      if (own & WEAPON_DIRECT) {
        cls = this.cls
        weapon = own & WEAPON
      } else if (own && this.body) {
        if (((this.body.counter << 16) >> 16) <= 1) this.turretFires = true
        return
      }
    }
    // The 001's shot goes where the stick points
    if (cls === base && this.stick.angle < 0) return
    const aim = this.aim
    const direction = ((aim + HALF_WAY) & WAYS) >>> 3
    const [across, down] = this.deck.weapons.place(base.shotPlaces, direction)
    this.things.addAfter(this, new Shot({
      weapon,
      direction: direction >>> 2,
      shooter: this,
      robots: false,
      deck: this.deck,
      x: (((across + this.px) & 0xffff) << 16) | 0,
      y: (((down + this.py) & 0xffff) << 16) | 0,
      vx: this.vx,
      vy: this.vy,
      heading: aim,
      aim
    }))
    this.counter = cls.fireDelay
    this.deck.shotFired = true
    this.player.shotsFired = this.player.shotsFired + 1
    if (cls.fireSound) this.deck.sound(this, cls.fireSound)
  }

  // Its end as the 001: an explosion, then gone; the deck left (the game over)
  * die (): Turns {
    this.deck.sound(this, DEATH_SOUND)
    this.watching = 0
    this.draw = SPRITE
    this.animate(LOOKS.exploding, EXPLOSION_PICTURE)
    this.px = this.px - DEATH_SHIFT
    this.py = this.py - DEATH_SHIFT
    this.deck.contacts.give(this, DEATH_BLAST, DEATH_BOX)
    let passes = 0
    for (let i = 0; i < PARTICLE_PASSES; i++) {
      for (let k = 0; k < PARTICLE_PASSES; k++) this.things.addAfter(this, new Particle({ kind: 'big', from: this, deck: this.deck }))
      yield
      passes++
    }
    this.deck.contacts.give(this, DEATH_SMOKE, SMOKE_BOX)
    while (passes <= EXPLOSION_PASSES) {
      yield
      passes++
    }
    this.present = false
    this.deck.contacts.give(this, 0, SMOKE_BOX)
    this.hidden = true
    yield * this.wait(GONE_PASSES)
    this.voyager.leaving = true
  }

  /** The stick it answers to: its player's, or still while its player is away. */
  get stick (): Controls { return this.voyager.controls }

  /** Its player gone from the deck: it, its body and its probe gone at once. */
  leaveDeck (): void {
    this.present = false
    if (this.body) this.deck.remove(this.body)
    if (this.probe) this.deck.remove(this.probe)
    this.deck.remove(this)
  }

  /** Its form's class (the player's form is its class's place). */
  get cls (): RobotClass { return this.deck.classes.of(this.player.form) }

  // Its body's contact kind (with a weight given), and what it watches for
  contactsOfForm (weight: number): void {
    this.watching = this.cls.contactMask
    this.stick.fireHeldStill = 0
    this.deck.contacts.give(this, weight | DROID_BODY | this.cls.contactKind, CONTACT_BOX)
  }

  // The form's drain on its energy (a point of its most every so often, by its class), the alarm's countdown (run
  // out while its animation is held, its animation goes on and the countdown starts again from its energy), and the
  // alert falling
  drain (): void {
    const clock = this.deck.clock.value
    const p = this.player
    if ((clock & this.cls.drain) === 0) {
      const most = (p.maxEnergy - 1) & 0xffff
      p.maxEnergy = most
      if (Droid.signed16(most) < Droid.signed16(p.energy)) {
        p.energy = most
        if (most === 0) this.timedOut = true
      }
    }
    let count = Droid.signed16(this.voyager.alarm - 1)
    if (count < 0 && this.frames && this.frames.wait < 0) {
      this.frames.wait = Droid.signed16(this.frames.wait & ~HELD_BIT)
      if (!this.voyager.away) this.voyager.sounds.sound(ALARM_SOUND, 2)
      count = p.energy
    }
    this.voyager.alarm = count & 0xffff
    if ((clock & ALERT_EVERY) === 0 && p.alert) p.alert = p.alert - 1
  }

  /**
   * Steering by the stick: it sets the aim; the facing and the heading turn toward it at the form's rate; the speed
   * rises toward the form's top while the stick is held, falls by its brake when let go, and by its slowing when the
   * stick points straight back.
   */
  steer (): void {
    const cls = this.cls
    const kind = this.contactKind
    if (kind & TRANSFER_MODE) {
      if (this.stick.fireHeld === 0) this.contactKind = kind & ~TRANSFER_MODE
    } else if (this.stick.fireHeldStill >= HOLD_TO_TRANSFER && (this.player.form !== 0 || (kind & WEIGHT) === 0)) {
      // Transfer mode (not as the 001 still settling): the probe put out
      this.contactKind = kind | TRANSFER_MODE
      this.probe = this.things.addAfter(this, new Probe({ droid: this, deck: this.deck }))
    }
    const stick = this.stick.angle
    if (stick >= 0) this.aim = stick
    if (this.speed === 0) this.heading = this.aim
    const turn = cls.turn
    const facing = this.deck.geometry.stepToward(this.aim, this.facing, turn)
    this.facing = (this.facing & 0xff00) | (facing & 0xff)
    this.player.arriveFacing = facing
    const aim = this.aim & 0xff
    const heading = this.heading
    let diff = ((aim - (heading & 0xff)) << 24) >> 24
    let rule = 'up'
    if (diff !== 0) {
      let h: number | null = heading
      const t = turn & 0xff
      const s = (v: number): number => (v << 24) >> 24
      if (diff > 0) h = s(diff) < s(t) ? this.aim : (heading & 0xff00) | ((heading + t) & 0xff)
      else {
        diff = (-diff) & 0xff
        if (diff === HALF_TURN) {
          rule = stick < 0 ? 'brake' : 'slow'
          h = null
        } else h = s(diff) < s(t) ? this.aim : (heading & 0xff00) | ((heading - t) & 0xff)
      }
      if (h !== null) this.heading = h
    }
    if (rule === 'up' && stick < 0) rule = 'brake'
    let speed = Droid.signed16(this.speed)
    if (rule === 'slow') speed = Math.max(0, speed - Droid.signed16(cls.slowDown))
    else if (rule === 'brake') speed = Math.max(0, speed - Droid.signed16(cls.brake))
    else speed = Math.min(Droid.signed16(cls.topSpeed), speed + Droid.signed16(cls.speedUp))
    this.setSpeed(speed)
  }

  setSpeed (s: number): void {
    this.speed = s & 0xffff
    const [vx, vy] = this.deck.geometry.velocity(this.speed, this.heading)
    this.vx = vx
    this.vy = vy
  }

  // Moved among the walls, the view following it
  moveAndFollow (box = BOX): void {
    this.deck.map.move(this, box)
    this.toScreen()
    // Its player views its deck while it moves there
    this.deck.follow(this.voyager.view!, this.screenY, VIEW_FROM, VIEW_TO)
    this.toScreen()
  }

  toScreen (): void {
    this.screenY = Droid.signed16(this.py - this.voyager.view!.y + SCREEN_DOWN)
  }

  /** Touched: an energiser charges it; robots' shots, blasts and heavier robots harm it; a robot bounces it. */
  touched (kinds: number): void {
    const p = this.player
    let sound = 0
    if (kinds & ENERGISER && p.energy + 1 <= p.maxEnergy) p.energy = p.energy + 1
    if (kinds & ROBOTS_SHOT) {
      sound = SHOT_SOUND
      const d = ((kinds & SHOT_WEIGHT) >> 5) + 3 - (this.contactKind & WEIGHT)
      if (d >= 0) {
        this.wound((d + 1) << 3)
        sound = HURT_SOUND
      }
    }
    if (kinds & BLAST) this.wound(TOUCH_HARM)
    if (kinds & ROBOT_BODY) {
      sound = BUMP_SOUND
      this.heading = this.contactAngle
      const cls = this.cls
      this.setSpeed(Math.min(Droid.signed16(this.speed + cls.slowDown * 2), Droid.signed16(cls.topSpeed)))
      const d = (kinds & WEIGHT) - (this.contactKind & WEIGHT)
      if (d > 0) this.wound((d + 2) << 1)
    }
    if (sound) this.deck.sound(this, sound)
  }

  // Energy lost; at none, its form is lost (or it dies as the 001) at its next turn. Attacked while its player is in a
  // transfer, it loses nothing: the transfer is broken off
  wound (amount: number): void {
    const p = this.player
    if (this.voyager.transferring) {
      this.voyager.disengage()
      return
    }
    if (p.energy === 0) return
    const left = Droid.signed16(p.energy - amount)
    if (left > 0) { p.energy = left; return }
    this.timedOut = true
    p.form = 0
    p.energy = 0
  }

  /** One turn: its energy gone, its end (or its form's) comes first. */
  turn (): void {
    if (this.timedOut && !this.leavingShip) {
      this.timedOut = false
      this.become(this.body ? this.formLost() : this.die())
      const b = this.behaviour as Turns<unknown>
      if (b.next().done && this.behaviour === b) this.end()
      return
    }
    super.turn()
  }

  static signed16 (v: number): number { return (v << 16) >> 16 }

  // Placed where the player arrives, facing as it left, the deck shown in its palette (the cleared deck's when it has
  // no robots); how it came: 'materialising' when not by lift
  arrive (): Arrival {
    const p = this.player
    const ship = this.deck.ship
    const cleared = ship.robots[this.deck.number] === 0
    this.voyager.shownPalette = cleared ? 'cleared' : 'deck'
    if (cleared && ship.robotsLeft === 0) this.deck.shipClearMessage(this)
    this.px = p.arriveX
    this.py = p.arriveY
    const h = p.arriveHeading
    this.facing = h
    this.heading = h
    this.aim = h
    if (p.deckChange === 0) return 'materialising'
    p.deckChange = 0
    return p.form === 0 ? 'liftAs001' : 'liftInForm'
  }

  // The ship cleared: transmitted off it, its picture going, its sparks fanned out, then gone a while, and the deck
  // left (its energy no longer matters)
  * transmitted (): Turns {
    this.leavingShip = true
    this.watching = 0
    this.deck.contacts.give(this, DROID_BODY, CONTACT_BOX)
    this.animate(LOOKS.formLost)
    yield * this.wait(GOING_PASSES)
    this.deck.sound(this, TRANSMITTED_SOUND)
    this.animate(LOOKS.dematerialising)
    this.fan(false)
    yield * this.wait(SPARKING_PASSES)
    this.hidden = true
    this.deck.contacts.give(this, 0, CONTACT_BOX)
    yield * this.wait(GONE_PASSES)
    this.voyager.leaving = true
  }

  // The sparks fanned out about its heading (shooting out first as it materialises)
  fan (outward = true): void {
    const spread = (SPARK_SPREAD * (SPARKS - 1)) & 0xffff
    let heading = (this.heading - (spread >>> 1)) & 0xffff
    for (let i = 0; i < SPARKS; i++) {
      this.things.addAfter(this, new Spark({ things: this.things, dice: this.dice, geometry: this.deck.geometry, x: this.x, y: this.y, heading, outward }))
      heading = (heading & 0xff00) | ((heading + SPARK_SPREAD) & 0xff)
    }
  }
}
