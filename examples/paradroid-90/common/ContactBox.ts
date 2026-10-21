// A contact box: where it starts across from the mob's point and how many masks of the contact strips it covers past
// the first, then the same down.

import type { ContactBoxValues } from './types.ts'

export class ContactBox {
  declare across: number
  declare acrossCount: number
  declare down: number
  declare downCount: number

  /** @param values { across, acrossCount, down, downCount } */
  constructor ({ across, acrossCount, down, downCount }: ContactBoxValues) {
    this.across = across
    this.acrossCount = acrossCount
    this.down = down
    this.downCount = downCount
  }
}
