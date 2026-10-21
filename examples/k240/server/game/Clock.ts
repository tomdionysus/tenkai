// The belt's time: a day is 100 frames (two seconds) and a year 99 days, the date written as the original shows it
// (E2.380.01). Each frame answers the marks it makes: a quarter day at 25, 50, 75 and 100 frames, the half day at
// 50, the new day at 100.

/** The options of a {@link Clock}. */
export interface ClockOptions {
  year?: number
  day?: number
  era?: string
}

/** The marks a frame reached. */
export interface ClockMarks {
  quarter: boolean
  half: boolean
  day: boolean
}

/** A clock as plain data. */
export interface ClockSave {
  era: string
  year: number
  day: number
  frame: number
  days: number
}

export class Clock {
  declare era: string
  declare year: number
  declare day: number
  /** Frames into the day, 0-99. */
  declare frame: number
  /** Days since the game began. */
  declare days: number

  constructor ({ year = 380, day = 1, era = 'E2' }: ClockOptions = {}) {
    this.era = era
    this.year = year
    this.day = day
    /** Frames into the day, 0-99. */
    this.frame = 0
    /** Days since the game began. */
    this.days = 0
  }

  static get FRAMES_A_DAY (): number { return 100 }
  static get DAYS_A_YEAR (): number { return 99 }

  /** One frame on: { quarter, half, day } for the marks reached. */
  advance (): ClockMarks {
    this.frame++
    const marks = { quarter: this.frame % 25 === 0, half: this.frame === 50, day: false }
    if (this.frame === Clock.FRAMES_A_DAY) {
      this.frame = 0
      marks.day = true
    }
    return marks
  }

  /** The date moved on a day (at the new day's mark). */
  nextDay (): void {
    this.days++
    this.day++
    if (this.day > Clock.DAYS_A_YEAR) {
      this.day = 1
      this.year++
    }
  }

  /** Whether today is one of every n days (n a power of two): the days of the year it divides. */
  every (n: number): boolean {
    return (this.day & (n - 1)) === 0
  }

  get date (): string {
    return this.era + '.' + this.year + '.' + String(this.day).padStart(2, '0')
  }

  save (): ClockSave {
    return Object.assign({}, this)
  }

  static load (saved: ClockSave): Clock {
    return Object.assign(new Clock(), saved)
  }
}
