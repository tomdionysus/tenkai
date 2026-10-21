// The original's fonts, in the order of its list, found by name.

import type { Font } from './Font.ts'

export class Fonts {
  declare list: Font[]
  declare byName: Map<string | null, Font>

  /** @param list */
  constructor (list: Font[]) {
    this.list = list
    this.byName = new Map(list.map((f) => [f.name, f]))
  }

  /** The font of a name (none named is a mistake). */
  of (name: string | null): Font {
    const f = this.byName.get(name)
    if (!f) throw new Error('no font named ' + name)
    return f
  }

  /** The font of a name, or null. */
  named (name: string): Font | null {
    return this.byName.get(name) || null
  }
}
