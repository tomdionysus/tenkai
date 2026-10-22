import type { Creature } from './Creature.ts'
import type { CreatureWorld, Routine } from './Creatures.ts'
import type { Ram } from './Ram.ts'

/** The game's variables these routines use, in the original's memory. */
const CAMERA_X = 0x2be
/** The way the hero faces (1 right, 0 left) */
const FACING = 0x2d9
/** The chosen item's type (1 the fist) */
const IN_HAND = 0x356
/** Set: the hero's feet do not follow the ground ($5036) */
const OFF_GROUND = 0x3b6
/** The camera's wall going right: its x (0 none) */
const WALL_RIGHT = 0x3be
/** Set when the creature of the west of the plains at $2FA0 (kill flag 3) has fallen: coming again, it lies there */
const FELLED = 0x455
/** The swarm's path (a long: the path's bytes) and its two places to start from (longs: x and y) */
const SWARM_PATH = 0x45a
const SWARM_START = 0x45e
const SWARM_LEADER = 0x462
/** The sprite object: its x (0 none), and the place of its script */
const OBJECT_X = 0xb1a
const OBJECT_SCRIPT = 0xb22
/** Set when the pit's beast (Zelek) is beaten: the plains' way to the ending */
const ZELEK_BEATEN = 0x458
/** Playfield 2's colours 10 to 15 in the two copper lists (a colour every 4 bytes) */
const COPPER_A = 0xc78
const COPPER_B = 0x1030
/** The slots by address: slot n is at $466 + n x $7A */
const SLOT_0 = 0x466
const SLOT_1 = 0x4e0
const SLOT_9 = 0x8b0
const SLOT_10 = 0x92a

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16
/** A byte as a signed number. */
const signedByte = (v: number): number => (v << 24) >> 24
/** A nibble as a signed number. */
const signedNibble = (v: number): number => (v & 8 ? v - 16 : v)
/** The creature's x less the camera's, as the original's word arithmetic has it. */
const onScreen = (c: Creature, ram: Ram): number => signed(c.x - ram.w(CAMERA_X))
/** A random number from the original's random numbers, masked. */
const masked = (world: CreatureWorld, mask: number): number => world.random() & mask

/**
 * The plains' creature routines (the plains, their east and the pit share them, and the pit's beast's, which are in
 * the same file; notes/creatures.md), written again: each keyed by its address in the original.
 */
export class PlainsRoutines {
  static readonly ROUTINES: Record<number, Routine> = {
    // The swarm (slots 0 to 10): one of four paths from the table at $B886 (the path, where it starts, where its
    // leader starts)
    0xb862: (_c, world) => PlainsRoutines.choosePath(world),
    // Along the swarm's path, a byte a frame (+$58 counts them): x by its high nibble, y by its low (signed); at $80
    // the path ends, on at $B8F4
    0xb906: (c, { ram }) => {
      const i = ram.w(c.at + 0x58)
      const step = ram.b((ram.l(SWARM_PATH) + signed(i)) >>> 0)
      if (step === 0x80) {
        c.pc = 0xb8f4
        return
      }
      c.x = c.x + signedNibble(step >> 4)
      c.y = c.y + signedNibble(step & 0xf)
      ram.setW(c.at + 0x58, i + 1)
    },
    // The swarm again from the path's start, on at $B8DE; its leader (slot 10) chooses a new path and starts from
    // its own place, on at $B84E
    0xb94a: (c, world) => {
      const { ram } = world
      ram.setL(c.at, ram.l(SWARM_START))
      c.pc = 0xb8de
      if (c.at === SLOT_10) {
        PlainsRoutines.choosePath(world)
        c.pc = 0xb84e
        ram.setL(c.at, ram.l(SWARM_LEADER))
      }
      ram.setW(c.at + 0x58, 0)
    },
    // The swarm's scripts: slots 9 down to 0 from the table at $B9AC
    0xb996: (_c, { ram }) => {
      for (let n = 0; n < 10; n++) ram.setL(SLOT_9 - n * 0x7a + 0xc, ram.l(0xb9ac + n * 4))
    },
    // A wait (counter B) of 1 to 128 frames, by chance
    0xbeaa: (c, world) => { c.countB = masked(world, 0x7f) + 1 },
    // A jumper: with the camera at $36BC or on, its death; off the screen ($D8 to $226 from the camera is on it),
    // in again
    0xc062: (c, world) => {
      const { ram } = world
      if (signed(ram.w(CAMERA_X)) >= 0x36bc) {
        c.pc = 0xc084
        return
      }
      const d = onScreen(c, ram)
      if (d < 0xd8 || d > 0x226) PlainsRoutines.jumpIn(c, world)
    },
    // A jumper comes in (up to the camera at $36BC; past it, it goes at $C102)
    0xc0b6: (c, world) => PlainsRoutines.jumpIn(c, world),
    // The one hurt only by the fist, keeping watch over the next slot's: flashing from a hit, with the fist in hand
    // and up to $3300, its flash stops and, unless it shows $3955A, it is thrown back (on at $C302, at $3FF2);
    // with anything else in hand it gains energy (up to $78)
    0xc11e: (c, { ram }) => {
      const next = c.at + 0x7a
      if (!ram.b(next + 0xb)) return
      if (ram.b(IN_HAND) !== 1) {
        if (ram.sb(next + 0xa) < 0x78) ram.setB(next + 0xa, ram.b(next + 0xa) + 1)
        return
      }
      if (ram.sw(next) > 0x3300) return
      ram.setB(next + 0xb, 0)
      if (ram.l(next + 0x10) === 0x3955a) return
      ram.setL(next + 0xc, 0xc302)
      ram.setW(next + 2, 0x3ff2)
    },
    // The fist's foe, each frame: mostly (15 in 16), from $196 on from the camera or at $3320 on, it may strike;
    // else it walks right (on at $C20A). Striking: with no sprite object out and within $226 of the camera (its
    // low byte at most 7) it throws (on at $C25E); else past $3120 it walks left (on at $C1B6)
    0xc16a: (c, world) => {
      const { ram } = world
      const r = masked(world, 0xf)
      if (!(r !== 0 && onScreen(c, ram) >= 0x196) && signed(c.x) < 0x3320) {
        c.pc = 0xc20a
        return
      }
      if (ram.w(OBJECT_X) !== 0) return
      const d = onScreen(c, ram)
      if (d <= 0x226 && signedByte(d) <= 7) {
        c.pc = 0xc25e
        return
      }
      if (signed(c.x) > 0x3120) c.pc = 0xc1b6
    },
    // Once it has fallen, it lies there saying nothing (no message, talk or special), on at $C484
    0xc46c: (c, { ram }) => {
      if (!ram.b(FELLED)) return
      c.pc = 0xc484
      PlainsRoutines.silent(c, ram)
    },
    // It says nothing more
    0xc476: (c, { ram }) => PlainsRoutines.silent(c, ram),
    // It has fallen (its death script)
    0xc4ee: (_c, { ram }) => ram.setB(FELLED, 1),
    // The creature of the east ($5360), each frame, by how far it is on from the camera: $196 to $1C9 it strikes (on at
    // $C608), $1CA to $1DF it steps (on at $C53C); from $1E0 on, by chance (1 in 64), or nearer than $196, up to
    // $5360 it walks (on at $C5B4)
    0xc500: (c, world) => {
      const { ram } = world
      const d = onScreen(c, ram)
      if (d >= 0x196) {
        if (d < 0x1ca) {
          c.pc = 0xc608
          return
        }
        if (d < 0x1e0) {
          c.pc = 0xc53c
          return
        }
        if (masked(world, 0x3f) !== 0) return
      }
      if (signed(c.x) <= 0x5360) c.pc = 0xc5b4
    },
    // Up to $5248 it falls (on at $C74C), and the sprite object's script goes on at $C926
    0xc5a0: (c, { ram }) => {
      if (signed(c.x) > 0x5248) return
      c.pc = 0xc74c
      ram.setL(OBJECT_SCRIPT, 0xc926)
    },
    // Slot 1's script to $C838; 8 bytes wide, it moves 8 right; 5 up
    0xc734: (c, { ram }) => {
      ram.setL(SLOT_1 + 0xc, 0xc838)
      if (c.w === 8) c.x = c.x + 8
      c.y = c.y - 5
    },
    // A falling piece: its frame steps every 4 frames (+$5B) by $6E, from $40486 back to $3FAA4; every +$59 frames
    // (+$58 counts) x by +$5A; y by +$57 for +$56 frames, the pairs from the table at $C8A8 (+$5F their index), a
    // count of 0 ending it (on at $C838)
    0xc83a: (c, { ram }) => {
      const a = c.at
      const tick = (o: number): number => { const v = (ram.b(a + o) - 1) & 0xff; ram.setB(a + o, v); return v }
      if (tick(0x5b) === 0) {
        ram.setB(a + 0x5b, 4)
        c.frame = (c.frame + 0x6e) >>> 0
        if (c.frame === 0x40486) c.frame = 0x3faa4
      }
      if (tick(0x58) === 0) {
        ram.setB(a + 0x58, ram.b(a + 0x59))
        c.x = c.x + ram.sb(a + 0x5a)
      }
      if (signedByte(tick(0x56)) <= 0) {
        const i = ram.b(a + 0x5f)
        const n = ram.b(0xc8a8 + i)
        ram.setB(a + 0x56, n)
        if (n === 0) {
          c.pc = 0xc838
          return
        }
        ram.setB(a + 0x57, ram.b(0xc8a8 + i + 1))
        ram.setB(a + 0x5f, i + 2)
      }
      c.y = c.y + ram.b(a + 0x57)
    },
    // The pieces set going: right one pixel every 2 frames from $5260, or left one every 3 from $5250, at $4160
    0xc8b0: (c, { ram }) => PlainsRoutines.piece(c, ram, 0x02020104, 0x5260),
    0xc8c8: (c, { ram }) => PlainsRoutines.piece(c, ram, 0x0303ff04, 0x5250),
    // The pit's beast (slot 1), kept by slot 0: it bobs by the table at $B422 (+$5A along it, $50 starting again);
    // it walks by +$58 (a count: above 0 two left a frame down to $4790, below 0 two right up to $4998, at 0 a new
    // one: with the camera up to $45FA $64 frames right, within $178 of it $1E right, up to $1F2 by chance (1 in 8)
    // a stay of 0 to $1F); struck with anything but item $10 in hand, its energy comes back and its flash stops
    0xb36e: (c, world) => {
      const { ram } = world
      const beast = SLOT_1
      const i = ram.w(c.at + 0x5a)
      let bob = ram.sb(0xb422 + signed(i))
      if (bob === 0x50) {
        bob = 0
        ram.setW(c.at + 0x5a, 0)
      } else {
        ram.setW(c.at + 0x5a, i + 1)
      }
      ram.setW(beast + 2, ram.w(beast + 2) + bob)
      const walk = ram.sw(c.at + 0x58)
      const bx = ram.sw(beast)
      if (walk > 0) {
        if (bx >= 0x4790) {
          ram.setW(c.at + 0x58, walk - 1)
          ram.setW(beast, bx - 2)
        } else {
          ram.setW(c.at + 0x58, 0)
        }
      } else if (walk < 0) {
        if (bx >= 0x4998) {
          ram.setW(c.at + 0x58, 0)
        } else {
          ram.setW(c.at + 0x58, walk + 1)
          ram.setW(beast, bx + 2)
        }
      } else if (signed(ram.w(CAMERA_X)) <= 0x45fa) {
        ram.setW(c.at + 0x58, -0x64)
      } else {
        const d = signed(bx - ram.w(CAMERA_X))
        if (d <= 0x178) ram.setW(c.at + 0x58, -0x1e)
        else if (d <= 0x1f2 && masked(world, 7) === 0) ram.setW(c.at + 0x58, masked(world, 0x1f))
      }
      if (ram.b(beast + 0xb) === 4 && ram.b(IN_HAND) !== 0x10) {
        ram.setB(beast + 0xa, ram.b(beast + 0xa) + 1)
        ram.setB(beast + 0xb, 0)
      }
    },
    // The pit's beast breathes fire: with no sprite object out and the camera from $4530 on, within $1AC of the
    // camera on at $B4A4, up to $240 on at $B4AC
    0xb478: (c, { ram }) => {
      if (ram.w(OBJECT_X) !== 0 || signed(ram.w(CAMERA_X)) < 0x4530) return
      const d = onScreen(c, ram)
      if (d <= 0x1ac) c.pc = 0xb4a4
      else if (d <= 0x240) c.pc = 0xb4ac
    },
    // And again: with no sprite object out, within $1AC on at $B4D8, up to $240 on at $B4E0
    0xb4b4: (c, { ram }) => {
      if (ram.w(OBJECT_X) !== 0) return
      const d = onScreen(c, ram)
      if (d <= 0x1ac) c.pc = 0xb4d8
      else if (d <= 0x240) c.pc = 0xb4e0
    },
    // The beast dies: slot 0 on at $B5C6 (it goes), playfield 2's colours 10 to 15 from the table at $B5EC
    0xb5c8: (_c, { ram }) => {
      ram.setL(SLOT_0 + 0xc, 0xb5c6)
      for (let n = 0; n < 6; n++) {
        ram.setW(COPPER_A + n * 4, ram.w(0xb5ec + n * 2))
        ram.setW(COPPER_B + n * 4, ram.w(0xb5ec + n * 2))
      }
    },
    // Zelek is beaten
    0xb5f8: (_c, { ram }) => ram.setB(ZELEK_BEATEN, 1),
    // The camera's wall at $3994: facing right there it is at $39AC and the hero's feet stop following the ground;
    // facing left it is at $3994 and they follow it again. With the camera at $39AC, on at $BDE0
    0xbdaa: (c, { ram }) => {
      const cx = ram.w(CAMERA_X)
      if (cx === 0x3994) {
        if (ram.b(FACING)) {
          ram.setW(WALL_RIGHT, 0x39ac)
          ram.setB(OFF_GROUND, 1)
        } else {
          ram.setB(OFF_GROUND, 0)
          ram.setW(WALL_RIGHT, 0x3994)
        }
        return
      }
      if (cx === 0x39ac) c.pc = 0xbde0
    }
  }

  /** The swarm's path, at random from the table at $B886 ($B862). */
  static choosePath (world: CreatureWorld): void {
    const { ram } = world
    const t = 0xb886 + masked(world, 3) * 0xc
    ram.setL(SWARM_PATH, ram.l(t))
    ram.setL(SWARM_START, ram.l(t + 4))
    ram.setL(SWARM_LEADER, ram.l(t + 8))
  }

  /** A jumper comes in ($C0B6): up to the camera at $36BC, at one of eight places along from the camera (the table
   * at $C104) at $40C4, the first four jumping right (frame $35ECA, on at $BF8E), the others left (frame $35988, on
   * at $BEBA); past it, it goes (on at $C102). */
  static jumpIn (c: Creature, world: CreatureWorld): void {
    const { ram } = world
    if (signed(ram.w(CAMERA_X)) > 0x36bc) {
      c.pc = 0xc102
      return
    }
    const r = masked(world, 0xe)
    c.x = ram.w(0xc104 + r) + ram.w(CAMERA_X)
    c.y = 0x40c4
    if (r < 8) {
      c.frame = 0x35eca
      c.pc = 0xbf8e
    } else {
      c.frame = 0x35988
      c.pc = 0xbeba
    }
  }

  /** No message, talk or special. */
  static silent (c: Creature, ram: Ram): void {
    ram.setL(c.at + 0x1e, 0)
    ram.setL(c.at + 0x22, 0)
    ram.setL(c.at + 0x72, 0)
  }

  /** A falling piece set going ($C8B0): its counts and step (+$58 to +$5B), its fall's first pair, at x, $4160. */
  static piece (c: Creature, ram: Ram, steps: number, x: number): void {
    ram.setW(c.at + 0x56, 0)
    ram.setB(c.at + 0x5f, 0)
    ram.setL(c.at + 0x58, steps)
    c.x = x
    c.y = 0x4160
  }
}
