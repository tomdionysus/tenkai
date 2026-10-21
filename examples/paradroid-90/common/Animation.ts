// An animation list: its entries in order, each a frame (the frame step, and how many passes it is held) or a command:
// start again, go on in another list (by its name), or stop. Read from the export (data/tables.json), where
// the lists are named (data/names.json keeps each name's place in the original).

import type { AnimationEntry } from './types.ts'

export class Animation {
  declare name: string
  declare entries: AnimationEntry[]

  /**
   * @param values
   * @param values.name the list's name
   * @param values.entries { frame, step, wait }, { restart }, { jump: list name } or { stop }
   */
  constructor ({ name, entries }: { name: string, entries: AnimationEntry[] }) {
    this.name = name
    this.entries = entries
  }

  /** Entry i. */
  entry (i: number): AnimationEntry {
    const e = this.entries[i]
    if (!e) throw new Error(`no entry ${i} in the animation ${this.name}`)
    return e
  }
}
