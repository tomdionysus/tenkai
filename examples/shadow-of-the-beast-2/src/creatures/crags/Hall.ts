import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The post with its chain at the hall's end (group 9's first, slot 0, $B21C): it stands, and holds the camera's right
 * wall at the hall's end.
 */
export class HallPost extends CragsKind {
  /** The wall: its x, for the camera's y in the range */
  static readonly WALL_X = 14836
  static readonly WALL_Y: [number, number] = [16832, 16992]

  life (): Turns { return this.standing() }

  * standing (): Turns {
    this.world.setWall('right', HallPost.WALL_X, ...HallPost.WALL_Y)
    yield * this.idle()
  }
}

/**
 * The chain hanging in the hall (group 9's second, slot 1, $B278): it hangs, and while the hero types a question it
 * keeps the question waiting for him.
 */
export class HallChain extends CragsKind {
  /** The frames a question waits, given again each frame of the typing */
  static readonly ASK_TIME = 250

  life (): Turns { return this.hanging() }

  * hanging (): Turns {
    for (;;) {
      if (this.hero.asking) this.hero.askTime = HallChain.ASK_TIME
      yield
    }
  }
}

/**
 * The dragon's head in the hall shown twice (group 9's third, slot 2, $B2A4): it is drawn at its place and
 * LOWER_BY lower on alternate frames.
 */
export class HallDragon extends CragsKind {
  static readonly LOWER_BY = 108

  life (): Turns { return this.showing() }

  * showing (): Turns {
    for (;;) {
      yield
      this.c.y += HallDragon.LOWER_BY
      yield
      this.c.y -= HallDragon.LOWER_BY
    }
  }
}

/** Barloom, the dragon in the hall (group 10, slot 11, $B216): he lies there and talks (notes/talk.md). */
export class Dragon extends CragsKind {
  life (): Turns { return this.idle() }
}
