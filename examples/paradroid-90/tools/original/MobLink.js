// The head of a list of mobs (or of a drawing band): a link like a mob's own, its `next` the list's first mob (a
// band's `bandNext` its first), so a mob's place in a list can be the head or the mob before it.

export class MobLink {
  /** @param {string} name the list's name */
  constructor (name) {
    this.name = name
    this.next = null
    this.bandNext = null
  }
}
