// The game's texts from messages.json: the status messages by number (their words expanded, a parameter as a
// number word where the text has a comma or {37}), the screens' texts, and the word table.

export class StatusText {
  /**
   * @param {object} messages messages.json: `status`, `text`, `words`, `numbers`
   * @param {function} title `title()`: the officer under control's rank and name ({63})
   */
  constructor (messages, title) {
    this.messages = messages
    this.title = title
  }

  /** Status message `id`, its words expanded, `param` as a number word. */
  status (id, param) {
    if (id === 0x3a) return param + ' MINUTES TO SELF DESTRUCT'
    const m = this.messages
    const number = param === undefined ? '' : (m.numbers[param] || String(param))
    return (m.status[id] || '')
      .replace(/\{(\d+)\}/g, (match, n) => Number(n) === 63 ? this.title() : Number(n) === 37 && param !== undefined ? number : m.words[n])
      .replace(' ,', param === undefined ? '' : ' ' + number)
  }

  /** Text n of the screens' table, its words expanded. */
  screen (n) {
    return (this.messages.text[n] || '').replace(/\{(\d+)\}/g, (m, w) => this.messages.words[w] || '')
  }
}
