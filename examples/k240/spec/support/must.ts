// A value the spec needs to be there: answered as it is, or the spec fails saying what was missing.

export const must = <T>(value: T | null | undefined, what: string): T => {
  if (value === null || value === undefined) throw new Error('no ' + what)
  return value
}
