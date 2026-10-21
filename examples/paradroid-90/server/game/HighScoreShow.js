// The high score entry's screen: the screen cleared, a framed window over a backdrop of hexagons, and two pictures of
// colour bars; faded in, then its tune, and seven banners set off a while apart, circling the screen.

import { Thing } from './Thing.js'
import { Hexagons } from './Hexagons.js'
import { GetReady } from './GetReady.js'
import { Lasting } from './Lasting.js'
import { Banner } from './Banner.js'

// Its pictures: the screen cleared (a box of colour 1), the window (a box of colour 2 within its clip, for three
// passes), the two pictures of colour bars (held at their sixth frame)
const BOX = 0x30
const CLEAR_PASSES = 2
const WINDOW_CLIP = { top: 32, barTop: 31, bottom: 176, left: 32, right: 288 }
const WINDOW = { draw: BOX, step: 2, depth: 4, clip: WINDOW_CLIP }
const WINDOW_PASSES = 3
const BARS = [0x50, 0x70]
const BARS_LOOK = { draw: 0x0c, offset: 0x13, frameBase: 1, step: 5, depth: 8 }
const BANNERS = 7
const BANNERS_APART = 28 // passes
const TUNE = 2

export class HighScoreShow extends Thing {
  /**
   * @param {object} options
   * @param {Things} options.things
   * @param {Dice} options.dice
   * @param {Fade} options.fade
   * @param {Geometry} options.geometry
   * @param {Sounds} options.sounds the player's sound
   */
  constructor ({ things, dice, fade, geometry, sounds }) {
    super()
    this.things = things
    this.dice = dice
    this.fade = fade
    this.geometry = geometry
    this.sounds = sounds
    this.draw = BOX
    this.heldStep = 1
  }

  * life () {
    // Its parts, each following it in the turns (the last made first)
    this.things.addAfter(this, new Lasting({ passes: WINDOW_PASSES, look: WINDOW }))
    this.things.addAfter(this, new Hexagons({ things: this.things, dice: this.dice, places: GetReady.HEXAGONS, choose: GetReady.PICTURE }))
    yield * this.wait(CLEAR_PASSES)
    for (const y of BARS) this.things.addAfter(this, new Lasting({ look: BARS_LOOK, y }))
    this.hidden = true
    this.fade.in('end')
    while (!this.fade.on()) yield
    this.sounds.music(TUNE)
    for (let i = 0; i < BANNERS; i++) {
      this.things.addAfter(this, new Banner({ things: this.things, geometry: this.geometry }))
      yield * this.wait(BANNERS_APART)
    }
  }
}
