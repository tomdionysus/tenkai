// Where two live object graphs differ: walked side by side from their roots (class, own fields, arrays, Sets and
// Maps), functions passed over, each pair of objects once. Answers the paths that differ, so a field a save leaves
// out shows by name.

export class GraphDifference {
  /**
   * @param {object} options
   * @param {number} options.most The most differences listed
   */
  constructor ({ most = 20 } = {}) {
    this.most = most
  }

  /** The differences between two graphs: ['path: what'...]. */
  between (a, b) {
    this.out = []
    this.seen = new Map()
    this.walk(a, b, 'root')
    return this.out
  }

  note (path, what) {
    if (this.out.length < this.most) this.out.push(path + ': ' + what)
  }

  walk (a, b, path) {
    if (this.out.length >= this.most) return
    if (typeof a === 'function' && typeof b === 'function') return
    if (a === b) return
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
      if (Number.isNaN(a) && Number.isNaN(b)) return
      this.note(path, JSON.stringify(a) + ' / ' + JSON.stringify(b))
      return
    }
    if (this.seen.get(a) === b) return
    this.seen.set(a, b)
    if (a.constructor !== b.constructor) {
      this.note(path, 'class ' + (a.constructor && a.constructor.name) + ' / ' + (b.constructor && b.constructor.name))
      return
    }
    if (a instanceof Set || a instanceof Map) {
      this.walk([...a], [...b], path)
      return
    }
    if (Array.isArray(a) && a.length !== b.length) {
      this.note(path, 'length ' + a.length + ' / ' + b.length)
      return
    }
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) {
      if (typeof a[k] === 'function' || typeof b[k] === 'function') continue
      if (!(k in a) && b[k] === undefined) continue
      if (!(k in b) && a[k] === undefined) continue
      this.walk(a[k], b[k], path + '.' + k)
    }
  }
}
