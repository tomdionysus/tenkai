// The original's inks, in the order of its list, found by the name the texts give.

import type { Ink } from './Ink.ts'

export class Inks {
  declare list: Ink[]

  /** @param list */
  constructor (list: Ink[]) {
    this.list = list
  }

  /** The first ink of a name, or null. */
  named (name: number): Ink | null {
    return this.list.find((k) => k.name === name) || null
  }
}
