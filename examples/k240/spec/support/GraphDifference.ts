// Where two live object graphs differ: walked side by side from their roots (class, own fields, arrays, Sets and
// Maps), functions passed over, each pair of objects once. Answers the paths that differ, so a field a save leaves
// out shows by name.

/** The options of a {@link GraphDifference}. */
export interface GraphDifferenceOptions {
  most?: number
}

/** A value of a graph walked: anything, its fields read by name. */
type Node = Record<string, unknown>

export class GraphDifference {
  declare most: number
  declare out: string[]
  declare seen: Map<object, unknown>

  /**
   * @param options
   * @param options.most The most differences listed
   */
  constructor ({ most = 20 }: GraphDifferenceOptions = {}) {
    this.most = most
  }

  /** The differences between two graphs: ['path: what'...]. */
  between (a: unknown, b: unknown): string[] {
    this.out = []
    this.seen = new Map()
    this.walk(a, b, 'root')
    return this.out
  }

  note (path: string, what: string): void {
    if (this.out.length < this.most) this.out.push(path + ': ' + what)
  }

  walk (a: unknown, b: unknown, path: string): void {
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
      this.walk([...a], [...(b as Set<unknown> | Map<unknown, unknown>)], path)
      return
    }
    if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) {
      this.note(path, 'length ' + a.length + ' / ' + b.length)
      return
    }
    const x = a as Node
    const y = b as Node
    const keys = new Set([...Object.keys(x), ...Object.keys(y)])
    for (const k of keys) {
      if (typeof x[k] === 'function' || typeof y[k] === 'function') continue
      if (!(k in x) && y[k] === undefined) continue
      if (!(k in y) && x[k] === undefined) continue
      this.walk(x[k], y[k], path + '.' + k)
    }
  }
}
