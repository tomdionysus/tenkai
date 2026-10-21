// A contact box: where it starts across from the mob's point and how many masks of the contact strips it covers past
// the first, then the same down.

export class ContactBox {
  /** @param {object} values { across, acrossCount, down, downCount } */
  constructor ({ across, acrossCount, down, downCount }) {
    this.across = across
    this.acrossCount = acrossCount
    this.down = down
    this.downCount = downCount
  }
}
