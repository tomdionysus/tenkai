// The game's clock: a 16-bit count that falls by one each pass (and each screen's cycle). Things time themselves by
// it (the raiders come every 64 passes) and the flow sets it to wait (a message is shown until it runs out).

export class Clock {
  declare _value: number

  /** @param value where it starts */
  constructor (value = 0) {
    this.value = value
  }

  get value (): number { return this._value }
  set value (v: number) { this._value = v & 0xffff }

  /** The count as a signed number. */
  get signed (): number { return (this._value << 16) >> 16 }

  /** A pass gone. */
  tick (): void { this.value = this._value - 1 }
}
