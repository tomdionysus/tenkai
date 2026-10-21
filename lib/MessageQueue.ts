/**
 * MessageQueue holds the messages of a modal message box: one shows at a time, others wait behind it in turn, and
 * each stays at least `hold` steps before a click can dismiss it (so a click meant for the game does not dismiss
 * a message that has just appeared). What a message is, and how the box draws it, is the game's: show it in a
 * {@link Screen} that is `modal` while `current` is set.
 *
 * @example
const hints = new MessageQueue({ hold: 30 })
if (hints.show({ text: 'Build a refinery.', picture: 63 })) game.showScreen(hintBox)
// each step:
hints.step()
// a click on the box:
if (hints.dismiss() && !hints.current) game.hideScreen(hintBox)
 */
class MessageQueue<M = unknown> {
  declare hold: number
  /** The message showing, or null */
  declare current: M | null
  declare waiting: [M, MessageClosed | null][]
  declare holding: number
  declare _closed: MessageClosed | null

  /**
   * @param options
   * @property hold Steps a message shows before it can be dismissed (default 0)
   */
  constructor (options: MessageQueueOptions = {}) {
    this.hold = options.hold || 0
    this.current = null
    this.waiting = []
    this.holding = 0
    this._closed = null
  }

  /** Whether a message shows. */
  get open (): boolean {
    return this.current !== null
  }

  /** Whether the message showing can be dismissed yet. */
  get ready (): boolean {
    return this.open && this.holding <= 0
  }

  /**
   * A message to show: at once if none shows, else after those before it.
   * @param message
   * @param closed Called when it is dismissed (optional)
   * @returns Whether it shows now (the box was closed)
   */
  show (message: M, closed: MessageClosed | null = null): boolean {
    if (this.open) {
      this.waiting.push([message, closed])
      return false
    }
    this._present(message, closed)
    return true
  }

  /** One step: the message showing is held a step less. */
  step (): void {
    if (this.holding > 0) this.holding--
  }

  /**
   * A click on the box: the message showing goes if it has been held long enough, and the next shows.
   * @returns Whether a message went
   */
  dismiss (): boolean {
    if (!this.ready) return false
    var closed = this._closed
    this.current = null
    this._closed = null
    if (closed) closed()
    if (this.waiting.length) this._present(...this.waiting.shift()!)
    return true
  }

  /** Forget every message, without calling their `closed`. */
  clear (): void {
    this.current = null
    this._closed = null
    this.waiting = []
  }

  _present (message: M, closed: MessageClosed | null): void {
    this.current = message
    this._closed = closed
    this.holding = this.hold
  }
}

/** Called when a message is dismissed. */
export type MessageClosed = () => void

/** The options of a {@link MessageQueue}. */
export interface MessageQueueOptions {
  hold?: number
}

export default MessageQueue
