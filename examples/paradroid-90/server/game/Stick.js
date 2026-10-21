// The player's stick and fire as the game reads them, once a pass: the stick's way as an angle (or -1 when it is
// still), fire held, fire newly pressed, and how many passes fire has been held with the stick still (holding fire
// still is how the droid starts a transfer, and how it takes a lift or uses a console). Where each read's input
// comes from is given: the player's latest command on the server, a play's input in the checks.

const FIRE_BUTTON = 2 // fire held, as the original keeps it
const NEWLY_PRESSED = 0x8000
const STILL = 5 // the stick's index when it is centred
// The stick's way for each index ((y + 1) * 4 + x + 1), 256 to a turn, 0 up
const WAYS = [0xa0, 0xc0, 0xe0, 0x00, 0x80, -1, 0x00, 0x00, 0x60, 0x40, 0x20, 0x00]

export class Stick {
  /**
   * @param {object} options
   * @param {object} options.state where the controls stand to start with (the start state's `controls`)
   * @param {object} options.source `read()` giving `{ x, y, fire }` for each read (x and y -1, 0 or 1, y down), or
   *   null to use the input given to `read`
   */
  constructor ({ state = {}, source = null } = {}) {
    this.source = source
    this.x = state.x || 0
    this.y = state.y || 0
    this.angle = state.angle === undefined ? -1 : ((state.angle << 16) >> 16)
    this.fireHeld = state.fireHeld || 0
    this.fireBefore = state.fireBefore || 0
    this.firePressed = state.firePressed || 0
    this.fireHeldStill = state.fireHeldStill || 0
  }

  /** The stick and fire read for the coming pass. */
  read (input = {}) {
    const { x = 0, y = 0, fire = false } = this.source ? this.source.read() : input
    this.fireBefore = this.fireHeld
    const f = fire ? FIRE_BUTTON : 0
    this.fireHeld = f
    const moved = (x | y) !== 0
    if (f) {
      if (f !== this.fireBefore) {
        this.firePressed |= NEWLY_PRESSED
        this.fireHeldStill = 0
      } else {
        this.firePressed = 0
        this.fireHeldStill = moved ? 0 : (this.fireHeldStill + 1) & 0xffff
      }
    } else {
      this.firePressed = 0
      this.fireHeldStill = 0
    }
    this.x = x
    this.y = y
    const index = ((y + 1) << 2) | (x + 1)
    this.angle = index === STILL ? -1 : WAYS[index]
  }

  /** Whether fire was pressed at the last read. */
  get pressed () { return this.firePressed !== 0 }
}
