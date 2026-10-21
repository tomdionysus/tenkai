// The server's log: one line per message, with the time and a level, to a stream (stdout for a terminal or a
// supervisor's log). Repeats of the same warning are counted rather than written each time, so a client sending
// nonsense many times a second cannot fill the log.

export class Logger {
  /**
   * @param {object} options
   * @param {object} options.out A stream with `write(text)` (default process.stdout)
   * @param {function} options.now The time as a Date (default new Date())
   * @param {string} options.level The lowest level written: 'debug', 'info', 'warn' or 'error' (default 'info')
   * @param {number} options.quiet Milliseconds within which a repeated message is only counted (default 10000)
   */
  constructor ({ out = process.stdout, now = () => new Date(), level = 'info', quiet = 10000 } = {}) {
    this.out = out
    this.now = now
    this.level = Logger.LEVELS.indexOf(level)
    this.quiet = quiet
    this.recent = new Map()
  }

  debug (text) { this.write('debug', text) }
  info (text) { this.write('info', text) }
  warn (text) { this.write('warn', text) }
  error (text, error) { this.write('error', error ? text + ': ' + (error.stack || error) : text) }

  write (level, text) {
    if (Logger.LEVELS.indexOf(level) < this.level) return
    const time = this.now()
    const seen = this.recent.get(text)
    if (seen && time - seen.at < this.quiet) {
      seen.repeats++
      return
    }
    if (seen && seen.repeats) this.out.write(`${time.toISOString()} ${level} (${seen.repeats} more like the next)\n`)
    this.recent.set(text, { at: time, repeats: 0 })
    // The list of recent messages is kept short
    if (this.recent.size > 200) this.recent.delete(this.recent.keys().next().value)
    this.out.write(`${time.toISOString()} ${level} ${text}\n`)
  }
}

Logger.LEVELS = ['debug', 'info', 'warn', 'error']
