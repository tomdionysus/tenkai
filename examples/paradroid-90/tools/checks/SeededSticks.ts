// A seeded run of joystick commands: each a direction and fire held for 1 to 40 frames, so a seed names a whole
// test (the kit's tracer draws its commands the same way).
export class SeededSticks {
  static readonly DIRECTIONS = ['still', 'up', 'down', 'left', 'right', 'upleft', 'upright', 'downleft', 'downright']
  declare state: number

  constructor (seed: number) { this.state = seed >>> 0 || 1 }

  next (): number {
    // xorshift32
    let x = this.state
    x ^= x << 13; x >>>= 0
    x ^= x >>> 17
    x ^= x << 5; x >>>= 0
    this.state = x
    return x
  }

  /** The next held command: { direction, fire, frames }. */
  command (): { direction: string, fire: boolean, frames: number } {
    const direction = SeededSticks.DIRECTIONS[this.next() % SeededSticks.DIRECTIONS.length]
    const fire = this.next() % 4 === 0
    const frames = 1 + this.next() % 40
    return { direction, fire, frames }
  }
}
