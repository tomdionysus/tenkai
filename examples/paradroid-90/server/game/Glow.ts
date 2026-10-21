// The glow over a charging energiser: brighter and faster, round and round; when the charge stops it waits for its
// glow to come round, then closes and is gone.

import { Thing } from './Thing.ts'
import { Frames } from './Frames.ts'
import type { Energiser } from './Energiser.ts'
import type { Turns } from './types.ts'

const SPRITE = 4
const DEPTH = 4
const PICTURE = 0x90
const GLOWING = 'glowing'
const CLOSING = 'glowClosing'

export class Glow extends Thing {
  declare energiser: Energiser
  declare frames: Frames

  constructor ({ energiser }: { energiser: Energiser }) {
    super({ x: energiser.x - (8 << 16), y: energiser.y - (8 << 16), depth: DEPTH })
    this.energiser = energiser
    this.onDeck = true
    this.draw = SPRITE
    this.frameBase = PICTURE
    this.animate(GLOWING)
  }

  * life (): Turns {
    while (!this.energiser.ending && !this.energiser.ended) yield
    yield
    while (this.frames.result < Frames.RESTARTED) yield
    this.animate(CLOSING)
    yield
    while (!this.frames.stopped) yield
  }
}
