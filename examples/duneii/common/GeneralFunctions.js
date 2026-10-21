// The script functions every script table shares (OpenDUNE's Script_General_*, the Amiga program's at $211bc,
// $211e0, $2896c): waiting, a random wait, doing nothing. Each takes the engine (arguments on its stack: peek(0)
// the last pushed) and returns a word.

export class GeneralFunctions {
  /**
   * @param {object} options
   * @param {Random} options.random The battle's random generator (the original's)
   */
  constructor ({ random }) {
    this.random = random
  }

  /** Waits peek 0 game ticks (in script ticks of 5). */
  delay (e) {
    e.delay = Math.floor((e.peek(0) & 0xffff) / 5)
    return e.delay
  }

  /** Waits a random part of peek 0 game ticks. */
  delayRandom (e) {
    e.delay = Math.floor(Math.floor(this.random.next() * (e.peek(0) & 0xffff) / 256) / 5)
    return e.delay
  }

  noOperation () {
    return 0
  }
}
