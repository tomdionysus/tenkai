// The belt's time: a day is 100 frames (two seconds) and a year 99 days, the date written as the original shows it
// (E2.380.01). Each frame answers the marks it makes: a quarter day at 25, 50, 75 and 100 frames, the half day at
// 50, the new day at 100.

export class Clock {
  constructor ({ year = 380, day = 1, era = 'E2' } = {}) {
    this.era = era
    this.year = year
    this.day = day
    /** Frames into the day, 0-99. */
    this.frame = 0
    /** Days since the game began. */
    this.days = 0
  }

  static get FRAMES_A_DAY () { return 100 }
  static get DAYS_A_YEAR () { return 99 }

  /** One frame on: { quarter, half, day } for the marks reached. */
  advance () {
    this.frame++
    const marks = { quarter: this.frame % 25 === 0, half: this.frame === 50, day: false }
    if (this.frame === Clock.FRAMES_A_DAY) {
      this.frame = 0
      marks.day = true
    }
    return marks
  }

  /** The date moved on a day (at the new day's mark). */
  nextDay () {
    this.days++
    this.day++
    if (this.day > Clock.DAYS_A_YEAR) {
      this.day = 1
      this.year++
    }
  }

  /** Whether today is one of every n days (n a power of two): the days of the year it divides. */
  every (n) {
    return (this.day & (n - 1)) === 0
  }

  get date () {
    return this.era + '.' + this.year + '.' + String(this.day).padStart(2, '0')
  }

  save () {
    return Object.assign({}, this)
  }

  static load (saved) {
    return Object.assign(new Clock(), saved)
  }
}
