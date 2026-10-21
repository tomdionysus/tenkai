// One of the high score screen's banners: it sets off down the screen, then circles for good, down one side and up
// the other, turning at each end; its label shows while it comes round the near side.

import { Thing } from './Thing.js'
import { BannerLabel } from './BannerLabel.js'

const SPEED = 1024
const DOWN = 0x40
const FIRST_RUN = 43 // passes down before it first turns
const RUN = 82 // passes along a side
const TURN_STEP = 8 // how far it turns a pass at an end
const NEAR_DEPTH = 12
const FAR_DEPTH = 8
const START_Y = 18
const SPRITE = 8
// Its pictures as it turns round an end, by quarter: { offset, frameBase } (a picture's shift and set)
const SIDE_ON = { offset: 8, frameBase: 6 }
const HALF_ROUND = { offset: 6, frameBase: 5 }
const END_ON = { offset: 4, frameBase: 10 }

export class Banner extends Thing {
  /**
   * @param {object} options
   * @param {Things} options.things where its label takes its turns
   * @param {Geometry} options.geometry
   */
  constructor ({ things, geometry }) {
    super({ y: START_Y << 16 })
    this.things = things
    this.geometry = geometry
    this.draw = SPRITE
    this.heading = DOWN
    this.speed = 0
    this.vx = 0
    this.vy = 0
    /** On the near side: drawn in front, its label shown. */
    this.near = false
    this.pictured(SIDE_ON)
  }

  /** Its picture as it turns: { offset, frameBase }. */
  pictured (look) {
    this.offset = look.offset
    this.frameBase = look.frameBase
  }

  * life () {
    this.things.addAfter(this, new BannerLabel(this))
    this.setSpeed(SPEED)
    this.near = true
    this.pictured(SIDE_ON)
    this.depth = NEAR_DEPTH
    yield * this.run(FIRST_RUN)
    for (;;) {
      yield * this.run(RUN)
      this.depth = FAR_DEPTH
      this.near = false
      yield * this.roundEnd(HALF_ROUND, END_ON)
      yield * this.run(RUN)
      this.depth = NEAR_DEPTH
      this.near = true
      yield * this.roundEnd(HALF_ROUND, SIDE_ON)
    }
  }

  // Passes moving straight on
  * run (passes) {
    for (let i = 0; i < passes; i++) {
      this.move()
      yield
    }
  }

  // Round an end: four passes turning, its picture changed, eight more, changed again, four more
  * roundEnd (middle, last) {
    yield * this.turning(4)
    this.pictured(middle)
    yield * this.turning(8)
    this.pictured(last)
    yield * this.turning(4)
  }

  * turning (passes) {
    for (let i = 0; i < passes; i++) {
      this.heading = (this.heading + TURN_STEP) & 0xffff
      this.setSpeed(this.speed)
      this.move()
      yield
    }
  }

  setSpeed (s) {
    this.speed = s
    const [vx, vy] = this.geometry.velocity(s, this.heading)
    this.vx = vx
    this.vy = vy
  }

  move () {
    this.x = (this.x + this.vx) | 0
    this.y = (this.y + this.vy) | 0
  }
}
