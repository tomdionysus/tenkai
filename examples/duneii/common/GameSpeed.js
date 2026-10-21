// The game speed setting (0 slowest to 4 fastest; the original boots at 4) and the original's routine that turns a
// timing into the one for the speed ($1d6f8, OpenDUNE's Tools_AdjustToGameSpeed). On the Amiga a timing marked not
// inverse is counted from the other end (speed 4 - speed), so at speed 4 the structure step every (15, 7, 30) game
// ticks comes every 7, as the emulator shows.

export class GameSpeed {
  /**
   * @param {object} options
   * @param {number} options.speed 0-4 (default 4, as the original starts)
   */
  constructor ({ speed = 4 } = {}) {
    this.speed = speed
  }

  /** The timing for the speed: `normal` at speed 2, toward `minimum` or `maximum` (each kept within half and double). */
  adjust (normal, minimum, maximum, inverse) {
    let speed = this.speed
    if (speed === 2 || speed > 4) return normal
    if (maximum > normal * 2) maximum = normal * 2
    if (minimum < normal >> 1) minimum = normal >> 1
    if (!inverse) speed = 4 - speed
    const down = (normal - minimum) >> 1
    const up = (maximum - normal) >> 1
    let v = normal
    if (speed === 0) v = normal - 2 * down
    else if (speed === 1) v = normal - down
    else if (speed === 3) v = normal + up
    else if (speed === 4) v = normal + 2 * up
    return Math.min(v, maximum)
  }

  snapshot () {
    return { speed: this.speed }
  }

  restore (s) {
    this.speed = s.speed
  }
}
