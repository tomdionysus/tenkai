// The server's log: one line per message, with the time and a level, to a stream (stdout for a terminal or a
// supervisor's log). Repeats of the same warning are counted rather than written each time, so a client sending
// nonsense many times a second cannot fill the log.

/** A level a message is written at, from the least to the most serious. */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

/** Where a log is written: a stream, or anything with its `write`. */
export interface LogStream {
  write (text: string): unknown
}

/** The options of a {@link Logger}. */
export interface LoggerOptions {
  out?: LogStream
  now?: () => Date
  level?: LogLevel
  quiet?: number
}

export class Logger {
  /** The levels, from the least to the most serious. */
  static readonly LEVELS: LogLevel[] = ['debug', 'info', 'warn', 'error']

  declare out: LogStream
  declare now: () => Date
  /** The lowest level written, as its index in `LEVELS`. */
  declare level: number
  declare quiet: number
  /** The messages written lately, each with when and how many times it has come again since. */
  declare recent: Map<string, { at: Date, repeats: number }>

  /**
   * @param options
   * @param options.out A stream with `write(text)` (default process.stdout)
   * @param options.now The time as a Date (default new Date())
   * @param options.level The lowest level written: 'debug', 'info', 'warn' or 'error' (default 'info')
   * @param options.quiet Milliseconds within which a repeated message is only counted (default 10000)
   */
  constructor ({ out = process.stdout, now = () => new Date(), level = 'info', quiet = 10000 }: LoggerOptions = {}) {
    this.out = out
    this.now = now
    this.level = Logger.LEVELS.indexOf(level)
    this.quiet = quiet
    this.recent = new Map()
  }

  debug (text: string): void { this.write('debug', text) }
  info (text: string): void { this.write('info', text) }
  warn (text: string): void { this.write('warn', text) }
  error (text: string, error?: unknown): void { this.write('error', error ? text + ': ' + ((error as { stack?: string }).stack || error) : text) }

  write (level: LogLevel, text: string): void {
    if (Logger.LEVELS.indexOf(level) < this.level) return
    const time = this.now()
    const seen = this.recent.get(text)
    if (seen && Number(time) - Number(seen.at) < this.quiet) {
      seen.repeats++
      return
    }
    if (seen && seen.repeats) this.out.write(`${time.toISOString()} ${level} (${seen.repeats} more like the next)\n`)
    this.recent.set(text, { at: time, repeats: 0 })
    // The list of recent messages is kept short
    if (this.recent.size > 200) this.recent.delete(this.recent.keys().next().value!)
    this.out.write(`${time.toISOString()} ${level} ${text}\n`)
  }
}
