// A shot trap: unseen until anything touches it, when it shows and puts out two emitters off to its side (see
// TrapEmitter); while touched it stays set; let alone, its emitters close, and ten passes later it hides again (touched
// in those ten, it springs again).

import { Fixture } from './Fixture.ts'
import { TrapEmitter } from './TrapEmitter.ts'
import type { Turns } from './types.ts'

const ANYTHING = 0xfff
const EMITTERS = [[189, -12], [189, 52]] // where its emitters sit from it
const RESET_PASSES = 10
const OFF_ABOVE = -128
const OFF_BELOW = 328
const SET = 'shotTrapSet' // its picture while set

export class ShotTrap extends Fixture {
  declare state?: 'held' | 'resetting' | 'idle'

  touched (): void {
    if (this.state !== 'held') this.become(this.sprung())
  }

  * sprung (): Turns {
    this.state = 'held'
    this.ending = false
    for (const [x, y] of EMITTERS) this.deck.things.addAfter(this, new TrapEmitter({ trap: this, deck: this.deck, x: this.x + (x << 16), y: this.y + (y << 16) }))
    this.watching = ANYTHING
    this.animate(SET)
    this.hidden = false
    this.toScreen()
    yield
    while (this.contacts & ANYTHING) {
      this.toScreen()
      yield
    }
    this.state = 'resetting'
    this.ending = true
    for (let i = 0; i < RESET_PASSES; i++) {
      this.toScreen()
      yield
    }
    this.state = 'idle'
    this.holdAnimation()
    for (;;) {
      if (this.screenY < OFF_ABOVE || this.screenY > OFF_BELOW) {
        this.watching = 0
        this.notVisited()
        return
      }
      this.hidden = true
      this.toScreen()
      yield
    }
  }
}
