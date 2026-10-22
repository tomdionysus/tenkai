// The names the remake gives each place's creature kinds and frames, by where they are in the original (a kind by
// its script's address, a frame by its address), for tools/creatures.ts to write into data/creatures/<place>.json.
// A kind or frame not named here gets a placeholder (creature-<n>, frame-<n>) until the place's creatures are
// written as classes (src/creatures/<place>/), when their names are given here.

export interface PlaceNames {
  /** A kind by its script's address, a frame by its address, a spawn definition by its address, a sprite object
   * definition by its address */
  kinds: Record<number, string>
  frames: Record<number, string>
  /** The named frames that have no header (shown in mode -1): their size, width in pixels and height */
  raw?: Record<number, [number, number]>
  spawns?: Record<number, string>
  things?: Record<number, string>
}

/** Sizes in a run, as `run` names them. */
const sizes = (from: number, step: number, count: number, size: [number, number]): Record<number, [number, number]> =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [from + i * step, size]))

/** The smoke a creature goes up in, which every place's creatures share: seven raw frames of 32 x 32 */
const SMOKE = 0x461d4
const SMOKE_STEP = 0x180
const SMOKE_STEPS = 7

/** Names in a run: name-0, name-1, ... from a first address, a step apart. */
const run = (name: string, from: number, step: number, count: number): Record<number, string> =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [from + i * step, name + '-' + i]))

/** The plains and their east share one creature table (src/creatures/plains/) */
const PLAINS: PlaceNames = {
  kinds: {
    0xc4f6: 'ogre',
    0xc672: 'blow',
    0xc82a: 'piece',
    0xc822: 'piece',
    0xc454: 'oldman',
    0xc114: 'watcher',
    0xc160: 'thrower',
    0xc3c6: 'puff',
    0xc402: 'puff',
    0xc436: 'puff',
    0xbe9e: 'jumper',
    0xbd8a: 'scenery',
    ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [0xb8b6 + i * 4, 'swarmer'])),
    0xb84a: 'leader'
  },
  frames: {
    0x2f922: 'leader',
    0x2fd0e: 'swarmer',
    0x35202: 'scenery',
    0x35988: 'jumper-left-0',
    0x35aee: 'jumper-left-1',
    0x35ca4: 'jumper-left-2',
    // Jumping right (set by the routine at $C0B6)
    0x35eca: 'jumper-right-0',
    0x36030: 'jumper-right-1',
    0x361e6: 'jumper-right-2',
    0x36c9c: 'thrower-walk-0',
    0x3746a: 'thrower-walk-1',
    0x37c38: 'thrower-walk-2',
    0x38406: 'thrower-throw-0',
    0x38bd4: 'thrower-throw-1',
    // Thrown back by the fist (the script at $C302, sent to by the routine at $C11E)
    0x3955a: 'thrower-thrown',
    0x39cb0: 'oldman-0',
    0x3a006: 'oldman-1',
    0x3a35c: 'oldman-fall-0',
    0x3a6b2: 'oldman-fall-1',
    0x3aa08: 'oldman-fall-2',
    0x3ad5e: 'oldman-fall-3',
    0x3b0b4: 'oldman-fall-4',
    0x3b39a: 'oldman-fall-5',
    0x3b5e0: 'oldman-fall-6',
    0x3b776: 'oldman-lying',
    0x3b86c: 'ogre-walk-0',
    0x3c172: 'ogre-walk-1',
    0x3ca78: 'ogre-walk-2',
    0x3d37e: 'ogre-strike-0',
    0x3dc84: 'ogre-strike-1',
    0x3e5ca: 'ogre-strike-2',
    0x3f030: 'ogre-fallen',
    0x3f9ae: 'blow',
    // The pieces turn through 23 frames $6E apart (the routine at $C83A)
    ...run('piece', 0x3faa4, 0x6e, 23),
    ...run('smoke', SMOKE, SMOKE_STEP, SMOKE_STEPS)
  },
  raw: sizes(SMOKE, SMOKE_STEP, SMOKE_STEPS, [32, 32]),
  spawns: {
    0xc39a: 'thrower-puff-0',
    0xc3d6: 'thrower-puff-1',
    0xc40a: 'thrower-puff-2',
    0xc646: 'blow',
    0xc7ca: 'piece-left',
    0xc7f6: 'piece-right'
  },
  things: { 0xc292: 'missile' }
}

export const NAMES: Record<string, PlaceNames> = {
  plains: PLAINS,
  'plains-east': PLAINS,
  /** The pit reads the plains' table two bytes on: only its last group, the beast and its keeper, is real */
  pit: {
    kinds: { 0xb364: 'keeper', 0xb44e: 'zelek', 0xb62c: 'zelek-puff', 0xb66c: 'zelek-puff', 0xb6b2: 'zelek-puff', 0xb6fc: 'zelek-puff', 0xb746: 'zelek-puff' },
    frames: {
      0x30ab0: 'zelek-0',
      0x32676: 'zelek-1',
      ...run('smoke', SMOKE, SMOKE_STEP, SMOKE_STEPS)
    },
    raw: sizes(SMOKE, SMOKE_STEP, SMOKE_STEPS, [32, 32]),
    spawns: { 0xb600: 'zelek-puff-0', 0xb640: 'zelek-puff-1', 0xb686: 'zelek-puff-2', 0xb6d0: 'zelek-puff-3', 0xb71a: 'zelek-puff-4' },
    things: { 0xb4e8: 'fire-tall', 0xb78c: 'fire-small' }
  },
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
