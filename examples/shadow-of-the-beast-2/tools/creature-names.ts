// The names the remake gives each place's creature kinds and frames, by where they are in the original (a kind by
// its script's address, a frame by its address), for tools/creatures.ts to write into data/creatures/<place>.json.
// A kind or frame not named here gets a placeholder (creature-<n>, frame-<n>) until the place's creatures are
// written as classes (src/creatures/<place>/), when their names are given here.

export interface PlaceNames {
  /** A kind by its script's address, a frame by its address, a spawn definition by its address, a sprite object
   * definition by its address */
  kinds: Record<number, string>
  frames: Record<number, string>
  spawns?: Record<number, string>
  things?: Record<number, string>
}

/** Names in a run: name-0, name-1, ... from a first address, a step apart. */
const run = (name: string, from: number, step: number, count: number): Record<number, string> =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [from + i * step, name + '-' + i]))

export const NAMES: Record<string, PlaceNames> = {
  lake: {
    kinds: { 0xd3de: 'flyer', 0xd6cc: 'boatman' },
    frames: {
      0x2e6ec: 'flyer-right-0',
      0x2e7c2: 'flyer-right-1',
      0x2e870: 'flyer-right-2',
      0x2e8de: 'flyer-right-3',
      0x2e964: 'flyer-right-4',
      0x2ea22: 'flyer-left-0',
      0x2eaf8: 'flyer-left-1',
      0x2eba6: 'flyer-left-2',
      0x2ec14: 'flyer-left-3',
      0x2ec9a: 'flyer-left-4',
      ...run('flyer-struck', 0x2ed58, 0x86, 6),
      0x2f07c: 'boatman'
    }
  }
}
