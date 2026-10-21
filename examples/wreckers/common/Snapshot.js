// Plain copies of objects for the station's snapshots: an object's own fields, deep, leaving out the fields named
// (its links to other objects, which each class saves its own way) and anything that is a function.

export class Snapshot {
  /**
   * @param {object} obj
   * @param {string[]} skip The fields to leave out
   * @returns {object} A deep copy of the rest, as JSON would carry it
   */
  static copy (obj, skip = []) {
    const out = {}
    for (const k of Object.keys(obj)) {
      if (skip.includes(k)) continue
      const v = obj[k]
      if (typeof v === 'function' || v === undefined) continue
      out[k] = Snapshot.clone(v)
    }
    return out
  }

  /** A deep copy of plain data (typed arrays become arrays). */
  static clone (v) {
    if (v === null || typeof v !== 'object') return v
    if (ArrayBuffer.isView(v)) return Array.from(v)
    return JSON.parse(JSON.stringify(v))
  }
}
