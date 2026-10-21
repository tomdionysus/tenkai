/** A value put in whole, in place of what was there. */
export interface ValuePatch<T = unknown> {
  __value: T
}

/** Changes inside an object or an array: for each key that changed, a patch or a removal; an array's new length. */
export interface NestedPatch {
  __patch: PatchEntries
}

/** A key removed. */
export interface Removed {
  __removed: 1
}

/** The keys of a {@link NestedPatch}: a patch or a removal for each key that changed, and an array's `__length`. */
export interface PatchEntries {
  __length?: number
  [key: string]: Patch | Removed | number | undefined
}

/** The patch that turns one value of type `T` into another ({@link StateDiff}). */
export type Patch<T = unknown> = ValuePatch<T> | NestedPatch

/** `Array.isArray`, as a guard to an array of unknown values. */
const isArray: (v: unknown) => v is unknown[] = Array.isArray

/**
 * Differences between two plain states (what `JSON.stringify` can write: objects, arrays, strings, numbers,
 * booleans and null), so a server can send each client only what changed since the last state it sent.
 *
 * A patch holds, for each key that changed, the new value, or a nested patch where both sides are objects or
 * both arrays; a removed key is marked `{ __removed: 1 }`, and a patch of an array carries its new length.
 * `apply` never changes the state it is given.
 *
 * @example
const patch = StateDiff.diff({ x: 1, y: [1, 2] }, { x: 2, y: [1, 2, 3] })
StateDiff.apply({ x: 1, y: [1, 2] }, patch)   // { x: 2, y: [1, 2, 3] }
 */
class StateDiff {
  /**
   * The patch that turns `a` into `b`, or undefined when they are equal.
   * @param a
   * @param b
   */
  static diff<T> (a: T, b: T): Patch<T> | undefined
  static diff (a: unknown, b: unknown): Patch | undefined {
    if (StateDiff.same(a, b)) return undefined
    const aArray = isArray(a)
    if (!StateDiff.isObject(a) || !StateDiff.isObject(b) || aArray !== Array.isArray(b)) return { __value: b }
    const patch: PatchEntries = {}
    let any = false
    if (aArray) {
      // Both are arrays here
      const bs = b as unknown as unknown[]
      if (a.length !== bs.length) {
        patch.__length = bs.length
        any = true
      }
      for (let i = 0; i < bs.length; i++) {
        const p = i < a.length ? StateDiff.diff(a[i], b[i]) : { __value: b[i] }
        if (p !== undefined) {
          patch[i] = p
          any = true
        }
      }
    } else {
      for (const k of Object.keys(b)) {
        const p = k in a ? StateDiff.diff(a[k], b[k]) : { __value: b[k] }
        if (p !== undefined) {
          patch[k] = p
          any = true
        }
      }
      for (const k of Object.keys(a)) {
        if (!(k in b)) {
          patch[k] = { __removed: 1 }
          any = true
        }
      }
    }
    return any ? { __patch: patch } : undefined
  }

  /**
   * `state` with `patch` applied, as a new value.
   * @param state
   * @param patch From `diff`, or undefined for no change
   */
  static apply<T> (state: T, patch: Patch<T> | undefined): T
  static apply (state: unknown, patch: Patch | undefined): unknown {
    if (patch === undefined) return state
    if ('__value' in patch) return StateDiff.copy(patch.__value)
    const p = patch.__patch
    if (isArray(state)) {
      const out = state.slice(0, '__length' in p ? p.__length : state.length)
      for (const k of Object.keys(p)) {
        if (k === '__length') continue
        // Every key of an array's patch but `__length` holds a patch
        out[Number(k)] = StateDiff.apply(state[Number(k)], p[k] as Patch)
      }
      return out
    }
    // An object's patch: each key holds a patch or a removal
    const out: Record<string, unknown> = Object.assign({}, state)
    for (const k of Object.keys(p)) {
      if (p[k] && (p[k] as Removed).__removed) delete out[k]
      else out[k] = StateDiff.apply((state as Record<string, unknown>)[k], p[k] as Patch)
    }
    return out
  }

  static isObject (v: unknown): v is Record<string, unknown> {
    return v !== null && typeof v === 'object'
  }

  static same (a: unknown, b: unknown): boolean {
    if (a === b) return true
    if (!StateDiff.isObject(a) || !StateDiff.isObject(b)) return false
    if (Array.isArray(a) !== Array.isArray(b)) return false
    const ka = Object.keys(a)
    if (ka.length !== Object.keys(b).length) return false
    return ka.every((k) => k in b && StateDiff.same(a[k], b[k]))
  }

  static copy<T> (v: T): T {
    return StateDiff.isObject(v) ? JSON.parse(JSON.stringify(v)) : v
  }
}

export default StateDiff
