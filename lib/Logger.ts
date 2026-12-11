var _defaultLogger: Logger | undefined

/** The options of a {@link Logger}. */
export interface LoggerOptions {
  /** The lowest level logged, a value or its name (optional, default {@link Logger.Warn}) */
  logLevel?: number | string
}

/**
 Logger provides a console based logging system.
 */
class Logger {
  declare logLevel: number

  /**
   * The Debug Log Level
   */
  static readonly Debug = 0
  /**
   * The Info Log Level
   */
  static readonly Info = 1
  /**
   * The Warn Log Level
   */
  static readonly Warn = 2
  /**
   * The Error Log Level
   */
  static readonly Error = 3

  constructor (options: LoggerOptions = {}) {
    if (typeof (options.logLevel) === 'string') options.logLevel = Logger.stringToLogLevel(options.logLevel)
    this.logLevel = options.logLevel == null ? Logger.Warn : options.logLevel
  }

  /**
   * Log a Debug message. printf style parameters are supported.
   * @param args The log message and params
   */
  debug (...args: unknown[]): void {
    if (this.logLevel > 0) return
    this.log('DEBUG', args)
  }

  /**
   * Log an Info message. printf style parameters are supported.
   * @param args The log message and params
   */
  info (...args: unknown[]): void {
    if (this.logLevel > 1) return
    this.log('INFO', args)
  }

  /**
   * Log a Warning message. printf style parameters are supported.
   * @param args The log message and params
   */
  warn (...args: unknown[]): void {
    if (this.logLevel > 2) return
    this.log('WARN', args)
  }

  /**
   * Log an Error message. printf style parameters are supported.
   * @param args The log message and params
   */
  error (...args: unknown[]): void {
    this.log('ERROR', args)
  }

  /**
   * Log a message with the given type and arguments. printf style parameters are supported.
   * @param type The log type (DEBUG, INFO, WARN, ERROR)
   * @param args The printf args
   */
  log (type: string, args: unknown[]): void {
    var d = new Date().toISOString()
    var fmt = args.shift()
    var s = Logger.format(fmt, args)
    if (type === 'ERROR') return console.error(d + ' [ERROR] ' + s)
    console.log(d + ' [' + type + '] ' + s)
  }

  /**
   * A printf-style message: `%s` a string, `%d` and `%i` an integer, `%f` a number (`%.2f` to two places), `%x` hex,
   * `%j`, `%o` and `%O` JSON, `%%` a percent sign; a width pads it (`%5d`, `%-8s` on the right, `%05d` with
   * zeros). Arguments left over are added after a space each.
   * @param fmt
   * @param args
   */
  static format (fmt: unknown, args: unknown[] = []): string {
    var rest = args.slice()
    var text = String(fmt === undefined ? '' : fmt).replace(/%([-0]?)(\d*)(?:\.(\d+))?([sdifxjoO%])/g, (m: string, flag: string, width: string, precision: string | undefined, code: string): string => {
      if (code === '%') return '%'
      if (!rest.length) return m
      var v = rest.shift()
      var out: string
      if (code === 's') out = String(v)
      else if (code === 'd' || code === 'i') out = String(Math.trunc(Number(v)))
      else if (code === 'f') out = precision === undefined ? String(Number(v)) : Number(v).toFixed(Number(precision))
      else if (code === 'x') out = Math.trunc(Number(v)).toString(16)
      else {
        try { out = JSON.stringify(v) as string } catch  { out = String(v) }
      }
      var w = Number(width || 0)
      if (out.length < w) out = flag === '-' ? out.padEnd(w) : out.padStart(w, flag === '0' ? '0' : ' ')
      return out
    })
    return rest.length ? text + ' ' + rest.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ') : text
  }

  /**
   * Parse a string and return a Log Level value
   * @param str The log level string - debug, info, warn, or error
   * @returns The log level value 0-3, or -1 if not found
   */
  static stringToLogLevel (str: string): number {
    const x: Record<string, number> = {
      debug: Logger.Debug,
      info: Logger.Info,
      warn: Logger.Warn,
      error: Logger.Error
    }
    str = str.toLowerCase()
    return (typeof (x[str]) === 'undefined') ? -1 : x[str]
  }

  /**
   * Return a log level string from the given value
   * @param logLevel log level value 0-3
   * @returns The log level string - debug, info, warn, error or unknown if not found
   */
  static logLevelToString (logLevel: number): string {
    const names: Record<number, string> = {
      0: 'debug',
      1: 'info',
      2: 'warn',
      3: 'error'
    }
    return names[logLevel] || 'unknown'
  }

  /**
   * Return the default logger
   * @returns The default Logger instance
   */
  static getDefaultLogger (): Logger {
    return _defaultLogger = _defaultLogger || new Logger()
  }
}

export default Logger
