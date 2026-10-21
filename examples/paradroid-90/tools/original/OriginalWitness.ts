// What a player could see of the original at a moment, read off its memory: the droid's game (score, energy, form,
// alert, ship and deck), the droid's place and facing, and the robots on the deck with their places and whether they
// show. The play checks compare it with the remake's own witness (Voyage.witness), so it says nothing of how either
// game keeps its state. It reads memory by the places in names.json alone, so it outlives any of the remake's classes.

import { OriginalPart } from './OriginalPart.ts'
import type { Witness, WitnessThing } from '../../server/game/Voyage.ts'

const CLASS_RECORD = 0x2e
const HIDDEN = 0x8000
// A robot's head, or the form the droid wears: a part of something else
const LINKED = 0x4000
const BODIES = 0x18
const ROBOT_BODY = 0x08
const LIST_GUARD = 4000

export class OriginalWitness extends OriginalPart {
  /** The facts, as Voyage.witness gives the remake's. */
  facts (): Witness {
    const robots: WitnessThing[] = []
    let guard = 0
    for (let a = this.memory.long(this.at('objects')); a && guard++ < LIST_GUARD; a = this.memory.long(a)) {
      if (this.word(a, 'flags') & LINKED) continue
      if ((this.word(a, 'contactKind') & BODIES) !== ROBOT_BODY) continue
      robots.push(this.thing(a, { form: this.word(a, 'kind') / CLASS_RECORD }))
    }
    const droid = this.memory.long(this.at('marked'))
    return {
      player: this.player(),
      droid: droid ? this.thing(droid) : null,
      robots: OriginalWitness.sorted(robots)
    }
  }

  /** Robots in a fixed order (by place), so the two games' lists compare whatever order they keep them in. */
  static sorted (things: WitnessThing[]): WitnessThing[] {
    // Robots have their forms
    return things.slice().sort((a, b) => a.y - b.y || a.x - b.x || (a.form as number) - (b.form as number))
  }

  player (): Witness['player'] {
    const record = this.at('playerRecord')
    const word = (name: string): number => this.memory.word(record + this.names.in('player', name))
    return {
      score: OriginalWitness.decimal(this.memory.long(record + this.names.in('player', 'score'))),
      energy: word('energy'),
      form: word('form') / CLASS_RECORD,
      alert: word('alert'),
      ship: word('ship'),
      deck: word('deck')
    }
  }

  // A thing on the deck: its place in whole pixels, its facing, whether it shows
  thing (a: number, more: Partial<WitnessThing> = {}): WitnessThing {
    return Object.assign({
      x: this.long(a, 'x') >> 16,
      y: this.long(a, 'y') >> 16,
      facing: this.word(a, 'facing') & 0xff,
      hidden: (this.word(a, 'draw') & HIDDEN) !== 0
    }, more)
  }

  word (a: number, field: string): number { return this.memory.word(a + this.names.field(field)) }
  long (a: number, field: string): number { return this.memory.long(a + this.names.field(field)) }

  // The score is kept as eight decimal digits, four bits each
  static decimal (v: number): number {
    let out = 0
    for (let shift = 28; shift >= 0; shift -= 4) out = out * 10 + ((v >>> shift) & 15)
    return out
  }
}
