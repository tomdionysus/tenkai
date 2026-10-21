// A high score banner's label: on its banner, shown while the banner comes round the near side.

import { Thing } from './Thing.ts'
import type { Banner } from './Banner.ts'
import type { Turns } from './types.ts'

const LOOK = { draw: 0x0c, offset: 0x0a, depth: 0x0c, frameBase: 4 }

export class BannerLabel extends Thing {
  declare banner: Banner

  /** @param banner what it is on */
  constructor (banner: Banner) {
    super({ x: banner.x, y: banner.y, depth: LOOK.depth })
    this.banner = banner
    this.draw = LOOK.draw
    this.offset = LOOK.offset
    this.frameBase = LOOK.frameBase
  }

  * life (): Turns {
    for (;;) {
      this.x = this.banner.x
      this.y = this.banner.y
      this.hidden = !this.banner.near
      yield
    }
  }
}
