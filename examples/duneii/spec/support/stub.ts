// A stand-in for a T in a spec: only the members the spec uses (a part's collaborator, a record of the state, a
// table of the data), passed where a T is taken.

export const stub = <T>(partial: object): T => partial as T

// A value the spec needs to be there: answered as it is, or the spec fails saying what was missing.
export const must = <T>(value: T | null | undefined, what: string): T => {
  if (value === null || value === undefined) throw new Error('no ' + what)
  return value
}
