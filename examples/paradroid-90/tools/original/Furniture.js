import { FurnitureGroup } from './FurnitureGroup.js'

// The deck's furniture groups and who has them: the free groups (the first of a kind is the next claimed) and the
// claimed ones, the latest claimed first. A group released goes to the front of the free ones.

export class Furniture {
  /**
   * @param {object} values
   * @param {object[]} values.groups each group's fields (see FurnitureGroup), by index
   * @param {number[]} values.free the free groups' indexes, in order
   * @param {number[]} values.claimed the claimed groups' indexes, in order
   */
  constructor ({ groups = [], free = [], claimed = [] } = {}) {
    this.groups = groups.map((g, i) => new FurnitureGroup(i, g))
    this.free = free.map((i) => this.groups[i])
    this.claimed = claimed.map((i) => this.groups[i])
  }

  /** The first free group of a kind, claimed by a mob; null when there is none. */
  claim (kind, owner) {
    const n = this.free.findIndex((g) => g.kind === kind)
    if (n < 0) return null
    const [group] = this.free.splice(n, 1)
    this.claimed.unshift(group)
    group.mark = 0
    group.owner = owner
    return group
  }

  /** A claimed group given back. */
  release (group) {
    const n = this.claimed.indexOf(group)
    if (n >= 0) this.claimed.splice(n, 1)
    this.free.unshift(group)
  }

  /** Every claimed group given back, the latest claimed first. */
  releaseAll () {
    while (this.claimed.length) this.release(this.claimed[0])
  }

  /** The claimed groups' owners, by group, as the mobs' census names them. */
  owners () { return this.claimed.map((g) => [g.index, g.owner]) }

  values () {
    return { groups: this.groups.map((g) => g.values()), free: this.free.map((g) => g.index), claimed: this.claimed.map((g) => g.index) }
  }
}
