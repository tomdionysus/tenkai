// Plain copies of objects for the station's snapshots: an object's own fields, deep, leaving out the fields named
// (its links to other objects, which each class saves its own way) and anything that is a function.

/** A value as JSON carries it: typed arrays as arrays of numbers, functions left out. */
export type Plain<T> = T extends (...args: never[]) => unknown
  ? never
  : T extends ArrayBufferView
    ? number[]
    : T extends readonly unknown[]
      ? { -readonly [K in keyof T]: Plain<T[K]> }
      : T extends object
        ? { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: Plain<T[K]> }
        : T

/**
 * An object's own fields but those named in K, as {@link Snapshot.copy} copies them (a mapped type rather than
 * `Omit`, which loses the named fields of a type with an index signature, such as a world's body).
 */
export type Copied<T, K extends PropertyKey = never> = {
  [P in keyof T as P extends K ? never : T[P] extends (...args: never[]) => unknown ? never : P]: Plain<T[P]>
}

export class Snapshot {
  /**
   * @param obj
   * @param skip The fields to leave out
   * @returns A deep copy of the rest, as JSON would carry it
   */
  static copy<T extends object, K extends keyof T = never> (obj: T, skip: readonly K[] = []): Copied<T, K> {
    const out: Record<string, unknown> = {}
    const fields = obj as Record<string, unknown>
    for (const k of Object.keys(obj)) {
      if ((skip as readonly PropertyKey[]).includes(k)) continue
      const v = fields[k]
      if (typeof v === 'function' || v === undefined) continue
      out[k] = Snapshot.clone(v)
    }
    return out as Copied<T, K>
  }

  /** A deep copy of plain data (typed arrays become arrays). */
  static clone<T> (v: T): Plain<T> {
    if (v === null || typeof v !== 'object') return v as Plain<T>
    if (ArrayBuffer.isView(v)) return Array.from(v as unknown as ArrayLike<number>) as Plain<T>
    return JSON.parse(JSON.stringify(v))
  }
}
