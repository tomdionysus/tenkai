// A particle thrown out by an explosion: scattered about it at a random speed and heading, it slows, stops at walls,
// and rises toward the screen until it fades out. None when what exploded was out of sight.

import { Thing } from './Thing.ts'
import type { Deck } from './Deck.ts'
import type { Turns } from './types.ts'

const HEADINGS = 0xff
const TOP_DEPTH = 12
const POINT_SHADOWED = 0x34 // a point of colour with its shadow
const FADE_RISE = 1

// Its kinds: the big particles' scatter, top speed, slowing a pass and rising a pass; the small ones'. Their
// colours flicker (an animation), and fade (another, of so many passes, then gone)
interface ParticleKind {
  scatter: number
  speed: number
  drag: number
  rise: number
  depth: number
  flicker: string
  fade: string
  fading: number
}

const KINDS: Record<'big' | 'small', ParticleKind> = {
  big: { scatter: 16, speed: 8192, drag: 448, rise: 1, depth: 0x18, flicker: 'bigParticleFlicker', fade: 'bigParticleFading', fading: 9 },
  small: { scatter: 8, speed: 4096, drag: 256, rise: 2, depth: 0x18, flicker: 'smallParticleFlicker', fade: 'smallParticleFading', fading: 5 }
}

export class Particle extends Thing {
  declare rules: ParticleKind
  declare from: Thing
  declare deck: Deck
  declare speed: number
  declare heading: number
  declare vx: number
  declare vy: number

  /**
   * @param options
   * @param options.kind 'big' or 'small'
   * @param options.from what exploded
   * @param options.deck
   */
  constructor ({ kind, from, deck }: { kind: 'big' | 'small', from: Thing, deck: Deck }) {
    super()
    this.rules = KINDS[kind]
    this.from = from
    this.deck = deck
    this.depth = this.rules.depth
    this.onDeck = true
    this.draw = POINT_SHADOWED
  }

  * life (): Turns {
    if (this.from.hidden) return
    const r = this.rules
    this.speed = this.deck.dice.below(r.speed)
    this.heading = this.deck.dice.masked(HEADINGS)
    const [vx, vy] = this.deck.geometry.velocity(this.speed, this.heading)
    this.vx = vx
    this.vy = vy
    this.px = this.from.px + (vx >> 16) + r.scatter
    this.py = this.from.py + (vy >> 16) + r.scatter
    this.animate(r.flicker)
    yield
    for (;;) {
      this.slow()
      this.x = (this.x + this.vx) | 0
      this.y = (this.y + this.vy) | 0
      const way = this.deck.map.clear(this, { left: 0, right: 0, top: 0, bottom: 0 })
      if (way === 'off') return
      if (way === 'walled' || this.rise()) break
      yield
    }
    // Fading out, still rising (a band a pass)
    this.animate(r.fade)
    for (let i = 0; i < r.fading; i++) {
      this.rise(FADE_RISE)
      yield
    }
  }

  // Its speed less its drag (stopping at none)
  slow (): void {
    const s = (this.speed - this.rules.drag) & 0xffff
    this.speed = s & 0x8000 ? 0 : s
    const [vx, vy] = this.speed ? this.deck.geometry.velocity(this.speed, this.heading) : [0, 0]
    this.vx = vx
    this.vy = vy
  }

  // Rising toward the screen; true on reaching the top
  rise (by = this.rules.rise): boolean {
    this.depth -= by
    if (this.depth <= TOP_DEPTH) {
      this.depth = TOP_DEPTH
      return true
    }
    return false
  }
}
