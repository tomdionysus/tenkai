// A console: unseen until a robot or the droid touches it, when its screen flickers on over three frames, and stays
// on while touched; the droid in transfer mode on it (with energy) asks for the console's menu, and the console waits
// until that player is back on the deck (the original's deck stands still meanwhile). Let go, it flickers off and
// waits again.

import { Fixture } from './Fixture.ts'
import type { Droid } from './Droid.ts'
import type { Turns } from './types.ts'
import type { WatchingKind } from './FurnitureMaker.ts'

const ON_PASSES = 7 // its screen flickering on: three frames of two passes, then the lit picture
const OFF_PASSES = 7 // and off
const TOUCHED = 0x401f // what keeps it on: bodies, the droid in transfer mode
const TRANSFER_MODE = 0x4000
const LIGHTING = 'consoleLighting' // its screen's animations: flickering on, then lit; flickering off
const DIMMING = 'consoleDimming'
const ON_SOUND = 69
const OFF_SOUND = 70

export class Console extends Fixture {
  declare kind: WatchingKind
  declare state?: 'on' | 'off'
  declare ask?: boolean

  touched (kinds: number): void {
    if (this.state === 'on') {
      if (kinds & TRANSFER_MODE) this.ask = true
      return
    }
    this.become(this.on())
  }

  * on (): Turns {
    this.state = 'on'
    this.hidden = false
    this.watching = 0
    this.deck.sound(this, ON_SOUND)
    this.animate(LIGHTING)
    // Its screen flickering on
    for (let i = 0; i < ON_PASSES; i++) {
      this.toScreen()
      yield
    }
    this.watching = TOUCHED
    this.toScreen()
    yield
    for (;;) {
      if (!(this.contacts & TOUCHED)) break
      if (this.ask) {
        // The droid wants the console: the menu asked for
        this.ask = false
        this.watching = 0
        const droid = this.deck.droidFor(this)
        this.deck.useConsole(droid)
        this.toScreen()
        yield
        while (Console.offDeck(droid)) {
          this.toScreen()
          yield
        }
        this.watching = TOUCHED
        this.toScreen()
        yield
        continue
      }
      this.toScreen()
      yield
    }
    // Off
    this.watching = 0
    this.deck.sound(this, OFF_SOUND)
    this.animate(DIMMING)
    for (let i = 0; i < OFF_PASSES; i++) {
      this.toScreen()
      yield
    }
    this.state = 'off'
    this.hidden = true
    this.watching = this.kind.watch
    yield * this.idle()
  }

  // Whether the droid that asked for the menu has its player off the deck still
  static offDeck (droid: Droid | null): boolean {
    return droid !== null && droid.voyager.offDeck
  }
}
