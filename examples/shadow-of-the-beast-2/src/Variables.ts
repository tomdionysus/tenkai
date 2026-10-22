/**
 * The game's flags and variables that the creatures, the sprite object, the people and the places' triggers share,
 * by name: what each is, and where the original keeps it (its address and size), for as long as the game's state is
 * in the original's memory. A new game clears them all.
 */
export const FLAGS = {
  /** Karamoon: the trapdoor in the ground has opened */
  trapdoorOpen: [0x441, 1],
  /** The goblins' caves: the chief has been woken; the bridge is down; two the caves' routines keep */
  chiefWoken: [0x43c, 1],
  bridgeDown: [0x43d, 1],
  caves43e: [0x43e, 1],
  caves43f: [0x43f, 1],
  /** The crags: the gate's guards are out; the gate's flag; the gate's object has come down; the ladder by the gate
   * has fallen (the sprite object's kill flag for the place's ladder entries, 1 of the crags' from $B94) */
  guardsOut: [0x440, 1],
  gateFlag: [0x442, 1],
  objectDown: [0x443, 1],
  ladderGone: [0xb95, 1],
  /** Barloom's: the lift's rise (counted down by 2 a frame); the cage's place and what hangs from it; three counts;
   * two ways; caught; the cage's state; the gate raised; two of its own; the beams' way and whether struck; the
   * floor broken; Barloom met; his door opened */
  liftRise: [0x432, 2],
  cageX: [0x434, 2],
  cageY: [0x436, 2],
  hangingX: [0x438, 2],
  hangingY: [0x43a, 2],
  barloomCountA: [0x444, 1],
  barloomCountB: [0x445, 1],
  barloomCountC: [0x446, 1],
  wayA: [0x447, 1],
  wayB: [0x448, 1],
  caught: [0x449, 1],
  cageState: [0x44a, 1],
  gateRaised: [0x44b, 1],
  barloom44c: [0x44c, 1],
  beamsWay: [0x44d, 1],
  beamsStruck: [0x44e, 1],
  barloom450: [0x450, 1],
  floorBroken: [0x451, 1],
  met: [0x452, 1],
  barloomOpen: [0x457, 1],
  /** The plains: the old man's ring given back; the guard felled; his gift given; Zelek beaten */
  ringBack: [0x454, 1],
  felled: [0x455, 1],
  giftGiven: [0x456, 1],
  zelekBeaten: [0x458, 1],
  /** TEN PINTS said: the hero is not hurt */
  cheat: [0x1816, 1]
} as const

export type FlagName = keyof typeof FLAGS
