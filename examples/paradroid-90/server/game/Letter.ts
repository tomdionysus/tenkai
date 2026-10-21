// A typed letter: it comes in by an entrance (chosen by the text's hook: its colours brightening, frame by frame),
// on some screens with its shadow under it for its first two passes (and in a nearer band), and once its entrance has
// played it is gone (the drawing keeps it on the screen).

import { Thing } from './Thing.ts'
import { Lasting } from './Lasting.ts'
import type { Frames } from './Frames.ts'
import type { Things } from './Things.ts'
import type { Turns } from './types.ts'

const LETTER = 0x24 // drawn as a letter: its code the frame base, its colours the frame step
const DEPTH = 0x24
const SHADOWED_DEPTH = 0xc
const SHADOW = { draw: LETTER, depth: 8, step: 0x10 }
const SHADOW_OFFSET = 2
const SHADOW_PASSES = 3

export class Letter extends Thing {
  declare shadowed: boolean
  declare code: number
  declare things: Things
  declare frames: Frames

  /**
   * @param options
   * @param options.code the character
   * @param options.x its place on the screen
   * @param options.y
   * @param options.entrance how it comes in
   * @param options.things where its shadow takes its turns
   * @param options.shadowed whether it comes in with a shadow
   */
  constructor ({ code, x, y, entrance, things, shadowed = false }: { code: number, x: number, y: number, entrance: Frames, things: Things, shadowed?: boolean }) {
    super({ x: x << 16, y: y << 16, depth: shadowed ? SHADOWED_DEPTH : DEPTH })
    this.shadowed = shadowed
    this.code = code
    this.things = things
    this.draw = LETTER
    this.frameBase = code
    this.frames = entrance
  }

  /** How it comes in. */
  get entrance (): Frames { return this.frames }

  * life (): Turns {
    if (this.shadowed) this.things.addAfter(this, new Lasting({ passes: SHADOW_PASSES, look: Object.assign({ frameBase: this.code }, SHADOW), follows: this, across: SHADOW_OFFSET, down: SHADOW_OFFSET }))
    for (;;) {
      yield
      if (this.frames.stopped) return
    }
  }
}
