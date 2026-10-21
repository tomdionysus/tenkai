// A high score banner's label: on its banner, shown while the banner comes round the near side.

import { Thing } from './Thing.js'

const LOOK = { draw: 0x0c, offset: 0x0a, depth: 0x0c, frameBase: 4 }

export class BannerLabel extends Thing {
  /** @param {Banner} banner what it is on */
  constructor (banner) {
    super({ x: banner.x, y: banner.y, depth: LOOK.depth })
    this.banner = banner
    this.draw = LOOK.draw
    this.offset = LOOK.offset
    this.frameBase = LOOK.frameBase
  }

  * life () {
    for (;;) {
      this.x = this.banner.x
      this.y = this.banner.y
      this.hidden = !this.banner.near
      yield
    }
  }
}
