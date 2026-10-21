// The game's texts from messages.json: the status messages by number (their words expanded, a parameter as a
// number word where the text has a comma or {37}), the screens' texts, and the word table.

import type { MessagesData } from '../common/types.ts'

export class StatusText {
  declare messages: MessagesData
  declare title: () => string

  /**
   * @param messages messages.json: `status`, `text`, `words`, `numbers`
   * @param title `title()`: the officer under control's rank and name ({63})
   */
  constructor (messages: MessagesData, title: () => string) {
    this.messages = messages
    this.title = title
  }

  /** Status message `id`, its words expanded, `param` as a number word. */
  status (id: number, param?: number): string {
    if (id === 0x3a) return param + ' MINUTES TO SELF DESTRUCT'
    const m = this.messages
    const number = param === undefined ? '' : (m.numbers[param] || String(param))
    return (m.status[id] || '')
      .replace(/\{(\d+)\}/g, (match, n: string) => Number(n) === 63 ? this.title() : Number(n) === 37 && param !== undefined ? number : m.words[Number(n)])
      .replace(' ,', param === undefined ? '' : ' ' + number)
  }

  /** Text n of the screens' table, its words expanded. */
  screen (n: number): string {
    return (this.messages.text[n] || '').replace(/\{(\d+)\}/g, (m, w: string) => this.messages.words[Number(w)] || '')
  }
}
