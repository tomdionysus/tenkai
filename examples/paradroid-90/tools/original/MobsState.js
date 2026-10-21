import { Mob } from './Mob.js'
import { Mobs } from './Mobs.js'
import { MobLink } from './MobLink.js'
import { FurnitureGroup } from './FurnitureGroup.js'

// Every mob and where it is, as plain values (the start's, remake/data/start.json, or a check's): each mob's numbers
// and its references, and the places' references; a reference is null, { mob: n } (the n-th mob), { link: name } (a
// list's or a band's head), { group: n } (a furniture group) or { place: n } (anything else the original named).

const REFERENCES = ['next', 'bandNext', 'parent', 'linked']

export class MobsState {
  /** The values of every mob and place (the mobs found from the places and from each other). */
  static save (mobs, furniture) {
    const order = []
    const index = new Map()
    const add = (o) => { if (o instanceof Mob && !index.has(o)) { index.set(o, order.length); order.push(o) } }
    const links = [mobs.objects, mobs.spares, mobs.paused, mobs.parked, ...mobs.bands]
    for (const l of links) { add(l.next); add(l.bandNext) }
    for (const o of [mobs.cursor, ...mobs.marked, ...mobs.slots, mobs.transferScreen]) add(o)
    for (const g of furniture.claimed) add(g.owner)
    for (let i = 0; i < order.length; i++) for (const k of REFERENCES) add(order[i][k])
    const ref = (o) => {
      if (o === null || o === undefined) return null
      if (o instanceof Mob) return { mob: index.get(o) }
      if (o instanceof MobLink) return { link: o.name }
      if (o instanceof FurnitureGroup) return { group: o.index }
      return { place: o }
    }
    return {
      mobs: order.map((o) => ({ values: { ...o.values }, refs: Object.fromEntries(REFERENCES.map((k) => [k, ref(o[k])])) })),
      heads: Object.fromEntries(Mobs.LISTS.map((n) => [n, ref(mobs[n].next)])),
      bands: mobs.bands.map((b) => ref(b.bandNext)),
      cursor: ref(mobs.cursor),
      marked: mobs.marked.map(ref),
      slots: mobs.slots.map(ref),
      transferScreen: ref(mobs.transferScreen),
      count: mobs.count,
      owners: furniture.claimed.map((g) => [g.index, ref(g.owner)])
    }
  }

  /**
   * The mobs the values give, the furniture groups' owners set.
   * @param {object} state as `save` gives it
   * @param {object} fields the field names and their places (names.json's)
   * @param {Furniture} furniture
   */
  static load (state, fields, furniture) {
    const mobs = new Mobs()
    const made = state.mobs.map((m) => Mob.of(fields, m.values))
    const links = Object.fromEntries([...Mobs.LISTS.map((n) => [n, mobs[n]]), ...mobs.bands.map((b) => [b.name, b])])
    const resolve = (r) => {
      if (!r) return null
      if (r.mob !== undefined) return made[r.mob]
      if (r.link !== undefined) return links[r.link]
      if (r.group !== undefined) return furniture.groups[r.group]
      return r.place
    }
    state.mobs.forEach((m, i) => { for (const k of REFERENCES) made[i][k] = resolve(m.refs[k]) })
    for (const n of Mobs.LISTS) mobs[n].next = resolve(state.heads[n])
    state.bands.forEach((r, i) => { mobs.bands[i].bandNext = resolve(r) })
    mobs.cursor = resolve(state.cursor)
    mobs.marked = state.marked.map(resolve)
    mobs.slots = state.slots.map(resolve)
    mobs.transferScreen = resolve(state.transferScreen)
    mobs.count = state.count
    for (const [g, r] of state.owners) furniture.groups[g].owner = resolve(r)
    return mobs
  }
}
