// One of the ship's decks, live whoever is on it: its map, its waypoints, the things on it taking their turns and
// what touches what, its robots (made with the ship, patrolling from its first pass) and raiders, and the players
// on it, each with a droid and a view over the deck that brings in the furniture listed for the rows it reaches (a
// deck nobody views has no furniture made, as the original's rows far off the view have none). What a thing asks of
// "the droid" is the droid on the deck nearest it, and its place on "the screen" is on the view nearest it; a deck
// with no player on it is all far off the screen. It draws from the game's dice while a player plays on it, else
// from dice of its own, so that a deck nobody watches draws nothing from the game's.

import { DeckKeeper } from './DeckKeeper.ts'
import { Panel } from './Panel.ts'
import { DeckMap } from './DeckMap.ts'
import { Droid } from './Droid.ts'
import { DeckRows } from './DeckRows.ts'
import { Particle } from './Particle.ts'
import type { Ship } from './Ship.ts'
import type { Waypoints } from '../../common/Waypoints.ts'
import type { Things } from './Things.ts'
import type { Thing } from './Thing.ts'
import type { Contacts } from './Contacts.ts'
import type { Dice } from './Dice.ts'
import type { Geometry } from '../../common/Geometry.ts'
import type { RobotMaker } from './RobotMaker.ts'
import type { FurnitureMaker } from './FurnitureMaker.ts'
import type { FurnitureGroups } from './FurnitureGroups.ts'
import type { RobotClasses } from '../../common/RobotClasses.ts'
import type { RobotClass } from '../../common/RobotClass.ts'
import type { Weapons } from '../../common/Weapons.ts'
import type { Typing } from './Typing.ts'
import type { DeckRecord } from '../../common/DeckRecord.ts'
import type { DeckListings } from '../../common/DeckListings.ts'
import type { Named } from '../../common/Named.ts'
import type { Animation } from '../../common/Animation.ts'
import type { AlertPulse, DeckCells } from '../../common/types.ts'
import type { Clock } from './Clock.ts'
import type { Voyager } from './Voyager.ts'
import type { Robot } from './Robot.ts'
import type { Lift } from './Lift.ts'
import type { PaletteName } from './Fade.ts'
import type { Turns } from './types.ts'

/** A player on a deck: its droid, its panel, its view's top line on the deck, the rows about its view. */
export interface DeckView {
  voyager: Voyager
  droid: Droid | null
  panel: Panel | null
  y: number
  rows: DeckRows
}

/** The options of a {@link Deck}. */
export interface DeckOptions {
  number: number
  ship: Ship
  map: DeckCells
  waypoints: Waypoints
  things: Things
  contacts: Contacts
  dice: Dice
  geometry: Geometry
  robots: RobotMaker
  furniture: FurnitureMaker
  groups: FurnitureGroups
  classes: RobotClasses
  weapons: Weapons
  alert: { pulses: AlertPulse[], animations: Named<Animation> }
  typing: Typing
}

const VIEW_ABOVE = 0x58 // the view's top line above the droid
const VIEW_BOTTOM = 0x540 // the lowest the view's top line goes (the deck's foot at the screen's)
const HEADING = 0xf0 // a listed robot's heading, in its bits' top four
const VARIANT = 3 // a listed thing's variant, in its bits' bottom two
const SCROLL_STEP = 8 // the most a view moves a pass
const SCREEN_DOWN = 8 // the screen's rows start this far below a view's top line
const NO_VIEW = 0x4000 // a screen line far off any screen, on a deck nobody views
const CLASS_SIZE = 0x2e // a class's place in the class table
const MOST_ALERT = 0xff
const WEIGHT = 7 // a body's weight, in its contact kind's low bits
const DECK_POINTS = 1000
const SHIP_POINTS = 1500
// An explosion: a blast of its side to what it touches for four passes, then smoke; nine frames of two passes
const EXPLODING = 0x20
const ROBOTS_SHOT = 0x100
const DROIDS_SHOT = 0x200
const EXPLOSION_BOX = 144
const SMOKE_BOX = 128
const EXPLOSION_PASSES = 18
const PARTICLE_PASSES = 4
const EXPLOSION_DEPTH = 20
const SPRITE = 4
const EXPLOSION_PICTURE = 0xa4
const EXPLODING_FRAMES = 'exploding'
// The raiders: every 64 passes, while the deck holds fewer raiders than the ship's level allows, its raider clock
// runs down (a warning at 100), then a raider may come aboard, when a draw's low seven bits reach the clock
const RAIDER_EVERY = 0x3f
const MOST_RAIDERS = 5
const RAIDERS_OVER_LEVEL = 2
const RAIDER_WARNING = 0x64
const RAIDER_CHANCE = 0x7f
const RAIDER_LINKS = 2 // a raider comes aboard at a waypoint with this many links or more
const WAYPOINT_SIZE = 8
// Sight: farther above or below the screen than these, a robot is not seen; the droid is looked at from its centre
const SIGHT_TOP = -0x60
const SIGHT_BOTTOM = 0x108
const DROID_CENTRE = 8
// Sounds: the four noises an explosion picks from, the robots' hums (loudest first, a step every 64 lines away), the
// raiders' warning, a deck cleared
const NOISE_SOUNDS = 0x64
const NOISES = 3
const NEAR_SOUNDS = 0x60
const NEAR_SHIFT = 6
const QUIETEST = 3
const EVERY_EIGHTH = 7
const WARNING_SOUND = 0x54
const DECK_CLEARED_SOUND = 0x5e
const FULL = 0xff // a palette's full level
const TRANSFER_MODE = 0x4000 // a droid's contact kind: in transfer mode

export class Deck {
  declare number: number
  declare ship: Ship
  declare map: DeckMap
  declare waypoints: Waypoints
  declare things: Things
  declare contacts: Contacts
  declare ownDice: Dice
  declare geometry: Geometry
  declare robots: RobotMaker
  declare furniture: FurnitureMaker
  declare groups: FurnitureGroups
  declare classes: RobotClasses
  declare weapons: Weapons
  declare alert: { pulses: AlertPulse[], animations: Named<Animation> }
  declare typing: Typing
  declare record: DeckRecord
  declare listings: DeckListings
  declare views: DeckView[]
  declare raiders: number
  declare raiderClock: number
  declare shotFired: boolean

  /**
   * @param options
   * @param options.number which deck of the ship
   * @param options.ship
   * @param options.map the deck's cells as exported: { cells, height }
   * @param options.waypoints the deck's waypoints
   * @param options.things its things
   * @param options.contacts what touches what among them
   * @param options.dice its own dice, for while no player is on it
   * @param options.geometry
   * @param options.robots makes a listed robot
   * @param options.furniture makes a listed piece of furniture
   * @param options.groups the furniture's groups of overlays
   * @param options.classes the robot classes
   * @param options.weapons the shot table and the classes' muzzles
   * @param options.alert the alert light's parts: { pulses, animations }
   * @param options.typing the typewriters (the ship cleared's message)
   */
  constructor ({ number, ship, map, waypoints, things, contacts, dice, geometry, robots, furniture, groups, classes, weapons, alert, typing }: DeckOptions) {
    this.number = number
    this.ship = ship
    this.map = new DeckMap(map)
    this.waypoints = waypoints
    this.things = things
    this.contacts = contacts
    this.ownDice = dice
    this.geometry = geometry
    this.robots = robots
    this.furniture = furniture
    this.groups = groups
    this.classes = classes
    this.weapons = weapons
    this.alert = alert
    this.typing = typing
    this.record = ship.deck(number)
    this.listings = ship.listings
    /** The players on it: each { voyager, droid, panel, y (the deck line at its view's top), rows }. */
    this.views = []
    /** Raiders aboard, and the clock that brings them (from the ship's). */
    this.raiders = 0
    // A ship's decks are made once it is boarded
    this.raiderClock = ship.record!.raiderClock
    /** A shot (or the probe's crackle) this pass: the robots that listen for one hear it. */
    this.shotFired = false
    // Each thing's place on the players' screens fixed at the end of its turn
    this.things.afterTurn = (t) => t.saw(this.views)
    // Its keeper, then its robots, waiting to be taken in at its first pass
    this.things.add(new DeckKeeper({ things: this.things }))
    for (const at of this.entries) if (this.listings.robot(at)) this.make(at)
  }

  /** The deck's listed entries, in order. */
  get entries (): number[] { return this.listings.entries(this.record.listed) }

  /** The pass clock. */
  get clock (): Clock { return this.ship.clock }

  /** The game's dice while a player plays on it, else its own (nobody on it, or all of them away at screens). */
  get dice (): Dice { return this.views.some((v) => !v.voyager.away) ? this.ship.dice : this.ownDice }

  /** The droids on it, on the deck (from their first turn). */
  get droids (): Droid[] { return this.views.map((v) => v.droid).filter((d): d is Droid => d !== null && d.present) }

  /** The droid on the deck nearest a thing (none when there is none). */
  droidFor (thing: Thing): Droid | null {
    let best: Droid | null = null
    let most = Infinity
    for (const d of this.droids) {
      const away = Math.abs(d.px - thing.px) + Math.abs(d.py - thing.py)
      if (away < most) { most = away; best = d }
    }
    return best
  }

  /**
   * The player a thing's harm is put down to: the owner of a droid's side thing touching it (a droid, its shot, its
   * form's body or blast), else the player of the droid nearest it, or none.
   */
  creditFor (thing: Thing): Voyager | null {
    for (const t of thing.touchers || []) {
      const v = Deck.ownerOf(t)
      if (v) return v
    }
    const d = this.droidFor(thing)
    return d ? d.voyager : null
  }

  // The player a thing belongs to, through what made it (a shot's shooter, a body's droid, a part's parent)
  static ownerOf (thing: Thing): Voyager | null {
    for (let t: Thing | null | undefined = thing, n = 0; t && n < 8; n++) {
      if (t.voyager) return t.voyager
      t = t.shooter || t.droid || t.parent
    }
    return null
  }

  /**
   * An effect a thing makes, heard by the players playing on the deck, on the side of the screen it is on (where it
   * was last put on the screen, for a thing that keeps that).
   */
  sound (thing: Thing, number: number): void {
    const x = thing.screenX !== undefined ? thing.screenX : thing.px
    for (const v of this.views) if (!v.voyager.away) v.voyager.sounds.bySide(x, number)
  }

  /** An effect on a channel, heard by the players playing on the deck. */
  soundOn (number: number, channel: number): void {
    for (const v of this.views) if (!v.voyager.away) v.voyager.sounds.sound(number, channel)
  }

  /** Effects packed a channel each (see Sounds), heard by the players playing on the deck. */
  soundsOn (numbers: number, more = 0): void {
    for (const v of this.views) if (!v.voyager.away) v.voyager.sounds.sounds(numbers, more)
  }

  /**
   * One of the four noises at random (the generator's noise), on the side of the screen a thing is on; none drawn
   * while nobody plays on the deck.
   */
  noise (thing: Thing): void {
    if (!this.views.some((v) => !v.voyager.away)) return
    this.sound(thing, (this.ship.dice.random.nextNoise() & NOISES) + NOISE_SOUNDS)
  }

  /**
   * A robot's hum every eighth pass, to each player whose droid is near it (a step quieter every 64 lines away, three
   * at most).
   */
  nearSound (thing: Thing): void {
    if (this.clock.value & EVERY_EIGHTH) return
    for (const v of this.views) {
      if (v.voyager.away || !v.droid || !v.droid.present) continue
      let d = ((v.droid.py - thing.py) << 16) >> 16
      if (d < 0) d = -d
      d >>= NEAR_SHIFT
      if (d <= QUIETEST) v.voyager.sounds.bySide(thing.px, d + NEAR_SOUNDS)
    }
  }

  /**
   * A palette shown to the players playing on the deck, at a level toward a colour (black unless given): by name, or
   * none for the one each shows the deck in.
   */
  palette (name: PaletteName | null, level = FULL, toward = 0): void {
    for (const v of this.views) if (!v.voyager.away) v.voyager.fade.show(name || v.voyager.shownPalette, level, toward)
  }

  /** A deck line's place on the screen: on the view nearest it (far off the screen when nobody views the deck). */
  screenY (y: number): number {
    let best = NO_VIEW
    for (const v of this.views) {
      const s = ((y - v.y + SCREEN_DOWN) << 16) >> 16
      if (Math.abs(s) < Math.abs(best)) best = s
    }
    return best
  }

  /** A player entering: its view placed over where its droid will arrive, the rows about it brought in. */
  enter (voyager: Voyager): DeckView {
    const p = voyager.player
    const y = Math.min(VIEW_BOTTOM, Math.max(this.map.viewTop, p.arriveY - VIEW_ABOVE))
    const view: DeckView = { voyager, droid: null, panel: null, y, rows: new DeckRows({ listings: this.listings, first: this.record.listed, make: (at) => this.make(at) }) }
    this.views.push(view)
    view.rows.ready(y, () => {})
    voyager.view = view
    return view
  }

  /** A player's droid and panel arriving (the droid takes its turn first). */
  arrive (voyager: Voyager): Droid {
    // A player arrives on the deck it has entered, its view there
    const view = voyager.view as DeckView
    view.panel = this.things.add(new Panel({ things: this.things, fade: voyager.fade, palette: () => voyager.shownPalette, alert: { player: voyager.player, sounds: voyager.sounds, away: () => voyager.away, ...this.alert } }))
    view.droid = this.things.add(new Droid({ deck: this, voyager, things: this.things, dice: this.ship.dice }))
    return view.droid
  }

  /** A player leaving the deck: its droid, its panel and its view gone. */
  leave (voyager: Voyager): void {
    const view = voyager.view
    if (!view) return
    if (view.droid) view.droid.leaveDeck()
    if (view.panel) view.panel.leaveDeck()
    this.views = this.views.filter((v) => v !== view)
    voyager.view = null
  }

  /** A thing gone from the deck at once (and anything of its own it names). */
  remove (thing: Thing): void {
    this.things.remove(thing)
    this.contacts.free(thing)
  }

  /** A class by its number. */
  classOf (form: number): RobotClass { return this.classes.of(form * CLASS_SIZE) }

  /**
   * A thing exploding (a robot destroyed, a mine set off): out of sight it just ends; else nine frames, a blast of its
   * side for what it touches, the screen flashed for a pass and particles thrown out for four passes, then its smoke.
   */
  * explosion (thing: Thing): Turns {
    this.noise(thing)
    if (thing.hidden) return
    const side = thing.robots === false ? DROIDS_SHOT : ROBOTS_SHOT
    thing.watching = 0
    thing.depth = EXPLOSION_DEPTH
    thing.draw = SPRITE
    thing.turnsFrame = false
    thing.animate(EXPLODING_FRAMES, EXPLOSION_PICTURE)
    this.contacts.give(thing, EXPLODING | side, EXPLOSION_BOX)
    this.palette('other')
    let passes = 0
    yield
    passes++
    this.palette(null)
    for (let i = 0; i < PARTICLE_PASSES; i++) {
      for (let k = 0; k < PARTICLE_PASSES; k++) this.things.addAfter(thing, new Particle({ kind: 'big', from: thing, deck: this }))
      yield
      passes++
    }
    this.contacts.give(thing, side, SMOKE_BOX)
    while (passes <= EXPLOSION_PASSES) {
      yield
      passes++
    }
  }

  /**
   * A robot's (or a head's) line of sight to the droid, looking from `point` across and down from its place: hidden
   * while a wall or a closed door is between them, or while it is far above or below the screen (where it was at its
   * last turn's end).
   */
  sight (thing: Thing, point: number): void {
    // What looks keeps its place on the screen
    const sy = ((thing.screenY as number) << 16) >> 16
    if (sy < SIGHT_TOP || sy > SIGHT_BOTTOM) { thing.hidden = true; return }
    const droid = this.droidFor(thing)
    if (!droid) return
    thing.hidden = false
    const x0 = ((thing.px + point) & 0xffff) >>> 3
    const y0 = ((thing.py + point) & 0xffff) >>> 3
    const x1 = ((droid.px + DROID_CENTRE) & 0xffff) >>> 3
    const y1 = ((droid.py + DROID_CENTRE) & 0xffff) >>> 3
    if (!this.map.clearSight(x0, y0, x1, y1)) thing.hidden = true
  }

  /** Whether the droid is within `range` of a thing and within `arc` of the way `facing` (256 a turn). */
  inSights (thing: Thing, facing: number, arc: number, range: number): boolean {
    const droid = this.droidFor(thing)
    if (!droid) return false
    const { angle, range: away } = this.geometry.angleAndRange(droid.px - thing.px, droid.py - thing.py)
    let off = ((angle - facing) << 24) >> 24
    if (off < 0) off = -off
    off &= 0xff
    return (arc & 0xff) >= off && ((range << 16) >> 16) >= ((away << 16) >> 16)
  }

  /** Whether the droid is on the deck and a thing shows (it has the droid in its line of sight). */
  droidThere (thing: Thing): boolean {
    return !thing.hidden && this.droidFor(thing) !== null
  }

  /** A listed thing used up for the ship (destroyed, taken over): its row makes it no more. */
  done (at: number): void {
    this.listings.setBits(at, this.listings.bits(at) | (1 << this.ship.doneBit))
  }

  /**
   * A robot destroyed: the tally of the player it is put down to rises, and every player's alert on the deck; the
   * deck's and the ship's robots fall; a deck cleared is shown in the cleared deck's palette and pays that player 1000
   * (the ship cleared 1500 more).
   */
  destroyed (robot: Robot): void {
    const by = robot.endedBy || this.creditFor(robot)
    if (by) by.player.robotsDestroyed = by.player.robotsDestroyed + 1
    this.alarm(robot)
    const ship = this.ship
    ship.robots[this.number] = (ship.robots[this.number] - 1) & 0xffff
    ship.robotsLeft = ship.robotsLeft - 1
    if (ship.robots[this.number] !== 0) return
    for (const v of this.views) v.voyager.shownPalette = 'cleared'
    this.palette(null)
    this.soundOn(DECK_CLEARED_SOUND, 3)
    if (by) by.player.scoreToAdd = by.player.scoreToAdd + DECK_POINTS
    if (ship.robotsLeft === 0) {
      if (by) by.player.scoreToAdd = by.player.scoreToAdd + SHIP_POINTS
      this.shipClearMessage(robot)
    }
  }

  // The alert of every player on the deck raised by a robot's end, by its weight
  alarm (robot: Robot): void {
    for (const v of this.views) {
      const p = v.voyager.player
      p.alert = Math.min(MOST_ALERT, p.alert + (((robot.contactKind & WEIGHT) + 2) << 1))
    }
  }

  /** "Ship clear of droids" typed, after a thing (the last robot, or a droid arriving on a cleared ship). */
  shipClearMessage (after: Thing): void {
    this.typing.type('shipClear', { after, things: this.things, sound: (n, c) => this.soundOn(n, c) })
  }

  /** A listed thing not used up after all (a transfer against it broken off). */
  undone (at: number): void {
    this.listings.setBits(at, this.listings.bits(at) & ~(1 << this.ship.doneBit))
  }

  /** A listed thing no longer made on this visit (it packed up): its row makes it again. */
  unvisit (at: number): void {
    this.listings.setBits(at, this.listings.bits(at) & ~(1 << this.ship.visitBit))
  }

  /**
   * A player's view following its droid on the screen: when its screen line leaves `from` to `to`, by the overshoot
   * (at most 8 lines a pass), within the deck; the rows it crosses come in.
   */
  follow (view: DeckView, screenY: number, from: number, to: number): void {
    let d
    if (screenY < from) d = screenY - from
    else if (screenY >= to) d = screenY - to
    else return
    d = Math.max(-SCROLL_STEP, Math.min(SCROLL_STEP, d))
    const y = Math.min(VIEW_BOTTOM, Math.max(this.map.viewTop, view.y + d))
    view.rows.moved(view.y, y)
    view.y = y
  }

  // A listed thing made once a visit, waiting to be taken in
  make (at: number): void {
    const visit = 1 << this.ship.visitBit
    const bits = this.listings.bits(at)
    this.listings.setBits(at, bits | visit)
    if (bits & visit) return
    // Its type: the next one along when it is done for (used up, destroyed), two along for each variant
    let type = this.listings.type(at)
    if (bits & (1 << this.ship.doneBit)) type++
    type += (bits & VARIANT) * 2
    const x = this.listings.column(at) << 3
    const y = this.listings.row(at) << 3
    const thing = this.listings.robot(at)
      ? this.robots.make({ type, entry: at, x, y, heading: bits & HEADING, deck: this })
      : this.furniture.make({ type, entry: at, x, y, deck: this })
    if (thing) this.things.spare(thing)
  }

  /** Between passes: the rows each view has crossed come in. */
  between (): void {
    for (const v of this.views) v.rows.run()
    this.shotFired = false
  }

  /**
   * Every 64 passes, while the deck holds fewer raiders than the ship's level allows: its raider clock runs down, and
   * below its warning a raider may come aboard, the likelier the lower the clock.
   */
  raiderTime (): void {
    if (this.clock.value & RAIDER_EVERY) return
    const most = Math.min(MOST_RAIDERS, ((this.ship.number + RAIDERS_OVER_LEVEL) << 16) >> 16)
    if (most <= this.raiders) return
    let clock = (this.raiderClock << 16) >> 16
    if (clock >= 0) {
      clock--
      this.raiderClock = clock & 0xffff
      if (clock === RAIDER_WARNING) this.soundOn(WARNING_SOUND, 2)
      if (clock > RAIDER_WARNING) return
    }
    const r = this.dice.next()
    if (clock > (r & RAIDER_CHANCE)) return
    // At a waypoint at random, of those with two or more links
    const count = this.waypoints.count
    if (!count) return
    const at = ((((count - 1) & 0xffff) * r) >>> 16) * WAYPOINT_SIZE
    if (this.waypoints.links(at) < RAIDER_LINKS) return
    this.things.spare(this.robots.raider({ x: this.waypoints.x(at), y: this.waypoints.y(at), deck: this }))
  }

  /** A raider destroyed: the droid's tally and the alert rise, the deck has a raider fewer. */
  raiderDestroyed (robot: Robot): void {
    const by = robot.endedBy || this.creditFor(robot)
    if (by) by.player.raidersDestroyed = by.player.raidersDestroyed + 1
    this.alarm(robot)
    this.raiders = this.raiders - 1
  }

  /** A droid at a console (in transfer mode, with energy): its player's menu asked for, the deck left. */
  useConsole (droid: Droid | null): void {
    if (!droid) return
    const v = droid.voyager
    if (!v.player.energy) return
    v.leaving = true
    v.consoleAsked = true
  }

  /**
   * A droid on a lift (in transfer mode): the lift's stop found, its place on the lift kept, the deck left; its
   * transfer mode let go (it stands in it no longer, so the lift does not take it again as it comes back). Not while
   * its player is off the deck already.
   */
  takeLift (lift: Lift, droid: Droid): void {
    const v = droid.voyager
    const p = v.player
    if (p.energy === 0 || v.offDeck) return
    droid.contactKind = droid.contactKind & ~TRANSFER_MODE
    const here = ((p.deck << 16) | ((lift.py << 5) & 0xff00) | ((lift.px >>> 3) & 0xff)) >>> 0
    const stops = this.ship.stops
    const at = stops.find(here)
    if (!at) return
    p.lift = at
    p.liftDeck = stops.lift(at)
    p.arriveX = droid.px - lift.px
    p.arriveY = droid.py - lift.py
    v.leaving = true
  }

  /** One pass: every thing's turn, then what touches what, then each player's drawing of it. */
  pass (): void {
    this.things.pass()
    this.contacts.test(this.things.list)
    for (const v of this.views) v.voyager.drawn(this.things)
  }
}
