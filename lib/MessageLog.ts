/**
 * MessageLog keeps the last few messages a game shows for a while each (a status line, the messages of a shooter's
 * corner): a message said shows for `hold` steps (or its own), the oldest goes when more than `lines` are showing,
 * and the game draws `texts` where it likes. Saying the message showing again starts its time afresh.
 *
 * @example
const log = new MessageLog({ lines: 4, hold: 240 })
log.say('Picked up a shotgun')
// each step:
log.step()
log.texts.forEach((text, i) => font.draw(context, text, 2, 2 + i * 8))
 */
class MessageLog {
  declare lines: number
  declare hold: number
  declare messages: LogMessage[]

  /**
   * @param options
   * @param options.lines Messages showing at once, the oldest dropped beyond (default 1)
   * @param options.hold Steps a message shows (default 180)
   */
  constructor (options: MessageLogOptions = {}) {
    this.lines = options.lines || 1
    this.hold = options.hold === undefined ? 180 : options.hold
    this.messages = []
  }

  /**
   * A message, shown from now for `hold` steps (or its own). Said while it is showing, its time starts afresh.
   * @param text
   * @param hold Steps this message shows (optional)
   */
  say (text: string, hold: number = this.hold): void {
    if (!text) return
    var left = this.messages.filter((m) => m.text !== text)
    left.push({ text, left: hold })
    while (left.length > this.lines) left.shift()
    this.messages = left
  }

  /** One step: each message's time down, those over gone. */
  step (): void {
    for (var m of this.messages) m.left--
    this.messages = this.messages.filter((m) => m.left > 0)
  }

  /** Everything gone at once. */
  clear (): void {
    this.messages = []
  }

  /** The messages showing, oldest first. */
  get texts (): string[] { return this.messages.map((m) => m.text) }

  /** The message showing (the newest), or ''. */
  get text (): string { return this.messages.length ? this.messages[this.messages.length - 1].text : '' }
}

/** The options of a {@link MessageLog}. */
export interface MessageLogOptions {
  lines?: number
  hold?: number
}

/** A message showing, and the steps it has left. */
export interface LogMessage {
  text: string
  left: number
}

export default MessageLog
