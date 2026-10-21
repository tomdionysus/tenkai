// Furniture that breaks: hit, it is used up for the ship. By kind:
//   explosive  shot: a burst that is a robots' shot to what is against it for ten frames, then gone
//   fragile    touched by a body or a shot: gone in a small burst
//   container  shots wear its life away (a shot of its own side for the pass it is hit); at none, it explodes
//   breakable  shot: its look changes to its broken one, five points if the droid's shot did it, a small burst
//   broken     its broken look only
//   pickup     touched by a body: the droid gets the bonus (the raiders held off); gone either way

import { Fixture } from './Fixture.ts'
import { Particle } from './Particle.ts'
import type { FixtureOptions } from './Fixture.ts'
import type { Turns } from './types.ts'

const ROBOTS_SHOT = 0x100
const ROBOT_BODY = 0x08
const SHOTS = 0x300
const SHOT_WEIGHT = 0xe0
const BY_DROID = 0x2210
const BURST_PASSES = 11
const ALIVE = 0x8000
const ENERGY = 0x7fff
const RAM_POINTS = 50 // the droid's shot ending a container
const BREAK_POINTS = 5
const BONUS_DELAY = 50 // the bonus holds the raiders off this many more counts
const BURSTING = 'explosiveBursting' // the explosive's burst
// Sounds: bursting, breaking (or a small burst), picked up
const BURST_SOUND = 100
const BREAK_SOUND = 67
const PICKUP_SOUND = 93
// A container's life by its kind, and where its explosion is centred from it
const LIVES: Record<number, number> = { 0x4333: 208, 0x4332: 160, 0x4337: 240, 0x4334: 240 }
const CENTRES: Record<number, [number, number]> = { 0x4333: [-4, -4], 0x4332: [-8, -8], 0x4337: [0, -4], 0x4334: [0, -4] }

export class Breakable extends Fixture {
  declare energy: number
  declare exploding?: boolean

  constructor (options: FixtureOptions) {
    super(options)
    // A container's kind names its life
    if (this.kind.name === 'container') this.energy = LIVES[this.kind.code as number] | ALIVE
  }

  touched (kinds: number): void {
    switch (this.kind.name) {
      case 'explosive': return this.become(this.burst())
      case 'fragile': return this.become(this.shatter())
      case 'container': return this.rammed(kinds)
      case 'breakable': return this.become(this.breaks(kinds))
      case 'pickup': return this.become(this.pickedUp(kinds))
      default:
    }
  }

  /** One turn: a container's life gone, it explodes (before anything touching it). */
  turn (): void {
    if (this.kind.name === 'container' && !(this.energy & ALIVE) && !this.exploding) {
      this.exploding = true
      this.become(this.containerExplodes())
      const b = this.behaviour as Turns<unknown>
      if (b.next().done && this.behaviour === b) this.end()
      return
    }
    super.turn()
  }

  // The explosive: used up, a burst, gone
  * burst (): Turns {
    this.deck.done(this.entry)
    this.watching = 0
    this.deck.contacts.give(this, ROBOTS_SHOT, 24)
    this.deck.sound(this, BURST_SOUND)
    this.animate(BURSTING)
    yield * this.wait(BURST_PASSES)
    this.liftOverlays()
    this.release()
  }

  // The fragile thing: gone in a small burst
  * shatter (): Turns {
    this.liftOverlays()
    this.release()
    this.deck.done(this.entry)
    this.px = this.px - 4
    this.py = this.py - 4
    yield * this.smallBurst(3, 3)
  }

  // A container hit: worn by the shot's weight, a shot of its side for this pass
  rammed (kinds: number): void {
    if (kinds & SHOTS) {
      const amount = (((kinds & SHOT_WEIGHT) >> 5) + 2) << 4
      if (this.energy & ALIVE) {
        const left = (((this.energy & ENERGY) - amount) << 16) >> 16
        if (left > 0) this.energy = left | ALIVE
        else {
          this.energy = 0
          const by = kinds & BY_DROID ? this.deck.creditFor(this) : null
          if (by) by.player.scoreToAdd = by.player.scoreToAdd + RAM_POINTS
        }
      }
    }
    this.become(this.ricochet())
  }

  * ricochet (): Turns {
    this.deck.contacts.give(this, ROBOTS_SHOT, this.kind.box)
    this.toScreen()
    yield
    this.deck.contacts.give(this, 0, this.kind.box)
    yield * this.idle()
  }

  // A container's life gone: its overlays lifted, used up, the big explosion
  * containerExplodes (): Turns {
    this.liftOverlays()
    this.release()
    this.deck.done(this.entry)
    const [dx, dy] = CENTRES[this.kind.code as number]
    this.px = this.px + dx
    this.py = this.py + dy
    yield * this.deck.explosion(this)
  }

  // The breakable fixture: its broken look, used up, points for the droid's shot, a small burst
  * breaks (kinds: number): Turns {
    this.liftOverlays()
    this.lay([2])
    this.deck.done(this.entry)
    const by = kinds & ROBOTS_SHOT ? null : this.deck.creditFor(this)
    if (by) by.player.scoreToAdd = by.player.scoreToAdd + BREAK_POINTS
    this.watching = 0
    this.deck.sound(this, BREAK_SOUND)
    this.px = this.px - 4
    this.py = this.py - 4
    for (let i = 0; i < 2; i++) {
      for (let k = 0; k < 3; k++) this.deck.things.addAfter(this, new Particle({ kind: 'small', from: this, deck: this.deck }))
      this.toScreen()
      yield
    }
    this.px = this.px + 4
    this.py = this.py + 4
    yield * this.idle()
  }

  // The bonus pickup: the droid's bonus (a robot just wastes it), gone
  * pickedUp (kinds: number): Turns {
    const by = kinds & ROBOT_BODY ? null : this.deck.creditFor(this)
    if (by) {
      const p = by.player
      p.bonusBits = p.bonusBits | (1 << (p.ship & 31))
      this.deck.raiderClock = (this.deck.raiderClock + BONUS_DELAY) & 0xffff
    }
    this.deck.sound(this, PICKUP_SOUND)
    this.liftOverlays()
    this.release()
    this.deck.done(this.entry)
  }

  // A small burst: so many small particles a pass for so many passes, then gone
  * smallBurst (passes: number, each: number): Turns {
    this.deck.sound(this, BREAK_SOUND)
    this.watching = 0
    this.deck.contacts.give(this, 0, 8)
    for (let i = 0; i < passes; i++) {
      for (let k = 0; k < each; k++) this.deck.things.addAfter(this, new Particle({ kind: 'small', from: this, deck: this.deck }))
      this.toScreen()
      yield
    }
  }

  release (): void {
    if (this.group) this.deck.groups.release(this.group)
    this.group = null
  }
}
