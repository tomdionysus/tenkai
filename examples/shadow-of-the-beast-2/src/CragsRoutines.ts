import type { Creature } from './Creature.ts'
import type { CreatureWorld, Routine } from './Creatures.ts'
import type { Ram } from './Ram.ts'

/** The game's variables these routines use, in the original's memory. */
const CAMERA_X = 0x2be
const CAMERA_Y = 0x2c0
/** The hero: a state byte his fall clears ($346), falling ($34F), his fall's steps ($350, $352), ducking ($355), on a
 * ladder ($3C4), and set when his punch is out at its full reach ($43646) */
const HERO_346 = 0x346
const FALLING = 0x34f
const FALL_STEPS = 0x350
const FALL_352 = 0x352
const DUCKING = 0x355
const ON_LADDER = 0x3c4
const FULL_REACH = 0x38f
/** The camera's walls: going left (x, then its y range) and going right */
const WALL_LEFT = 0x3b8
const WALL_LEFT_Y = 0x3ba
const WALL_RIGHT = 0x3be
const WALL_RIGHT_Y = 0x3c0
/** The hero is typing a question, and the time it waits for him */
const ASKING = 0x3c7
const ASK_TIME = 0x3cc
/** Flags the place's routines keep: the gate's guards are out ($440), the gate's object has come down ($443) */
const GUARDS_OUT = 0x440
const OBJECT_DOWN = 0x443
/** The sprite object's place, and the place of its script */
const OBJECT_X = 0xb1a
const OBJECT_Y = 0xb1c
const OBJECT_SCRIPT = 0xb22
/** Kill flags 27 and 28 (counted from $B5C; the crags' own are from $B74); flag 1 of the crags' object entries
 * (theirs from $B94) */
const KILLED_27 = 0xb77
const KILLED_28 = 0xb78
const OBJECT_FLAG_1 = 0xb95
/** The tune playing (the music player is asked for it at $F3C6) */
const TUNE = 0xbc0
/** The hero's second colour in the two copper lists */
const HERO_COLOUR_A = 0xdb0
const HERO_COLOUR_B = 0x1168
/** The map's bytes the ladder by the gate is made of (at $4D800, 32 to a column), eight of them */
const LADDER_TILES = 0x4e2d0

/** A slot's address: slot n is at $466 + n x $7A; and its fields */
const slot = (n: number): number => 0x466 + n * 0x7a
const X = 0
const Y = 2
const FLASH = 0xb
const PC = 0xc
const REMOVE_X = 0x62
const REMOVE_Y = 0x6a

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16
/** A long as a signed number. */
const signedLong = (v: number): number => v | 0
/** The creature's x less the camera's, as the original's word arithmetic has it. */
const onScreen = (c: Creature, ram: Ram): number => signed(c.x - ram.w(CAMERA_X))
/** A random number from the original's random numbers, masked. */
const masked = (world: CreatureWorld, mask: number): number => world.random() & mask
/** The ladder's eight map bytes cleared. */
const clearLadder = (setMap: (address: number, tile: number) => void): void => {
  for (let i = 0; i < 8; i++) setMap(LADDER_TILES + i, 0)
}

/**
 * The crags' creature routines (the hall shares them; notes/creatures.md), written again: each keyed by its address in
 * the original.
 */
export class CragsRoutines {
  static readonly ROUTINES: Record<number, Routine> = {
    // The camera's wall going right at $39F4, for the camera's y $41C0 to $4260
    0xb226: (_c, { ram }) => CragsRoutines.wall(ram, WALL_RIGHT, 0x39f4, 0x41c0, 0x4260),
    // While the hero types a question, it waits for him ($FA frames again)
    0xb282: (_c, { ram }) => { if (ram.b(ASKING)) ram.setW(ASK_TIME, 0xfa) },
    // The climbers: with slot 2 free (or slot 5, for the second) and $58 to $5C below the camera, by chance (1 in 4),
    // on at $B344 (or $B48C)
    0xb300: (c, world) => CragsRoutines.climber(c, world, slot(2), 0xb344),
    0xb45a: (c, world) => CragsRoutines.climber(c, world, slot(5), 0xb48c),
    // The first climber at $39FC, $4200, the camera's wall going right at $38BE for its y $4192 to $4204
    0xb32a: (c, { ram }) => {
      c.x = 0x39fc
      c.y = 0x4200
      CragsRoutines.wall(ram, WALL_RIGHT, 0x38be, 0x4192, 0x4204)
    },
    // The second at $3A58, $4200
    0xb484: (c) => {
      c.x = 0x3a58
      c.y = 0x4200
    },
    // The giant's keeper: the encounter's tune (3), then as $B5A8
    0xb594: (c, world) => {
      const { ram } = world
      if (ram.b(TUNE) !== 3) {
        ram.setB(TUNE, 3)
        world.tune(3)
      }
      CragsRoutines.keeper(ram)
    },
    // The giant (slot 3) hit: its energy back to $78; unless already falling (its script at $B7AA on), or the hero's
    // punch at its full reach, it falls (with slot 0 free, on at $B7AA at $41B2), flashing
    0xb5a8: (_c, { ram }) => CragsRoutines.keeper(ram),
    // The giant, each frame, between the bounds the table at $B5EA gives its kill number (5 or 6): from $159 on from
    // the camera, past the right bound it walks back (on at $B756); else by chance (3 in 4) beyond $DA it strikes,
    // high with the hero ducking (on at $B6A6), else by chance low (on at $B658, 3 in 4) or high; else short of the
    // left bound it walks on (on at $B702)
    0xb5f6: (c, world) => {
      const { ram } = world
      const t = 0xb5ea + signed(ram.w(c.at + 0x60) - 5) * 6
      const d = onScreen(c, ram)
      const x = signed(c.x)
      if (d > 0x158 && ram.sw(t + 2) < x) {
        c.pc = 0xb756
        return
      }
      if (masked(world, 3) !== 0 && d > 0xda) {
        if (!ram.b(DUCKING) && masked(world, 3) !== 0) c.pc = 0xb658
        else c.pc = 0xb6a6
        return
      }
      if (ram.sw(t) > x) c.pc = 0xb702
    },
    // The giant's blow: the frames its scripts at $B8FA and $B948 show ($16 and $1B low, $17 and $1C high)
    0xb694: (_c, { ram }) => {
      ram.setW(0xb8fc, 0x16)
      ram.setW(0xb94a, 0x1b)
    },
    0xb6f0: (_c, { ram }) => {
      ram.setW(0xb8fc, 0x17)
      ram.setW(0xb94a, 0x1c)
    },
    // The giant falls back: short of the bound at +4 of its row in $B5EA, the further on in its walk (its script
    // place) the slower (6 to 1 a frame, into +$58), its fall from the start (+$5A), and on at $B8AA
    0xb82a: (c, { ram }) => {
      const t = 0xb5ea + signed(ram.w(c.at + 0x60) - 5) * 6
      if (ram.sw(t + 4) <= signed(c.x)) return
      const pc = signedLong(c.pc)
      const speed = pc <= 0xb7c8 ? 6 : pc <= 0xb7d4 ? 5 : pc <= 0xb7e4 ? 4 : pc <= 0xb7f8 ? 3 : pc <= 0xb80c ? 2 : 1
      ram.setW(c.at + 0x58, speed)
      ram.setW(c.at + 0x5a, 0)
      c.pc = 0xb8aa
    },
    // Its fall: back by its speed (+$58), down by the next byte of the table at $B8E4 (+$5A, which stays at an 8);
    // below $4208, on at $B8F6
    0xb8b4: (c, { ram }) => {
      const i = ram.w(c.at + 0x5a)
      const drop = ram.b(0xb8e4 + signed(i))
      if (drop !== 8) ram.setW(c.at + 0x5a, i + 1)
      c.x = c.x - ram.w(c.at + 0x58)
      c.y = c.y + drop
      if (signed(c.y) > 0x4208) c.pc = 0xb8f6
    },
    // The pair on the bridge keep the camera between them: its walls for the camera's y $4020 to $70D0, by where the
    // camera is and whether each has fallen (slot 0 or slot 2 at $40D0 or below); at $3490 all four (slots 0 to 3)
    // stop, on at $BAEC, and there and at $3652 there are no walls
    0xba3c: (c, { ram }) => {
      ram.setW(WALL_RIGHT_Y, 0x4020)
      ram.setW(WALL_RIGHT_Y + 2, 0x70d0)
      ram.setW(WALL_LEFT_Y, 0x4020)
      ram.setW(WALL_LEFT_Y + 2, 0x70d0)
      const cx = signed(ram.w(CAMERA_X))
      const fallen0 = ram.sw(slot(0) + Y) >= 0x40d0
      const fallen2 = ram.sw(slot(2) + Y) >= 0x40d0
      if (cx === 0x3490) {
        c.pc = 0xbaec
        for (let n = 0; n < 4; n++) ram.setL(slot(n) + PC, 0xbaec)
      }
      if (cx === 0x3490 || cx === 0x3652) {
        ram.setW(WALL_RIGHT, 0)
        ram.setW(WALL_LEFT, 0)
        return
      }
      if (cx >= 0x3588) {
        ram.setW(WALL_LEFT, fallen0 ? 0x3588 : 0)
        return
      }
      if (cx <= 0x3518) {
        ram.setW(WALL_RIGHT, fallen2 ? 0x3518 : 0)
        return
      }
      if (cx > 0x3558 || cx < 0x3548) return
      ram.setW(WALL_LEFT, fallen2 ? 0x3548 : 0)
      ram.setW(WALL_RIGHT, fallen0 ? 0x3558 : 0)
    },
    // At $160 on from the camera, on at $BC1C, and the slot before's script to $BAF4
    0xbc02: (c, { ram }) => {
      if (onScreen(c, ram) !== 0x160) return
      c.pc = 0xbc1c
      ram.setL(c.at - 0x7a + PC, 0xbaf4)
    },
    // With the camera at $34E6: on at $BC98 (slot 3 too), slots 0 and 2 on at $BB98
    0xbc78: (c, { ram }) => {
      if (ram.w(CAMERA_X) !== 0x34e6) return
      c.pc = 0xbc98
      ram.setL(slot(3) + PC, 0xbc98)
      ram.setL(slot(0) + PC, 0xbb98)
      ram.setL(slot(2) + PC, 0xbb98)
    },
    // No walls
    0xbd2e: (_c, { ram }) => {
      ram.setW(WALL_LEFT, 0)
      ram.setW(WALL_RIGHT, 0)
    },
    // The gate: with its guards out, they stand at $3850, $3830, $3810 (slots 7 to 9), the camera's wall going left
    // at $36F8 for y up to $40F0, on at $BDFE, slot 8's script to $BE04 and slot 9's to $BE0E; else kill flag 28 set
    0xbe14: (c, { ram }) => {
      if (!ram.b(GUARDS_OUT)) {
        ram.setB(KILLED_28, 1)
        return
      }
      ram.setW(slot(7) + X, 0x3850)
      ram.setW(slot(8) + X, 0x3830)
      ram.setW(slot(9) + X, 0x3810)
      CragsRoutines.wall(ram, WALL_LEFT, 0x36f8, 0, 0x40f0)
      c.pc = 0xbdfe
      ram.setL(slot(8) + PC, 0xbe04)
      ram.setL(slot(9) + PC, 0xbe0e)
    },
    // With the camera at $3652, up to $40D0: the guards come out (slot 8 on at $BFBE, slot 9 at $C01E), on at $BE86
    0xbe5a: (c, { ram }) => {
      if (ram.w(CAMERA_X) !== 0x3652 || signed(ram.w(CAMERA_Y)) > 0x40d0) return
      c.pc = 0xbe86
      ram.setL(slot(8) + PC, 0xbfbe)
      ram.setL(slot(9) + PC, 0xc01e)
      ram.setB(GUARDS_OUT, 1)
    },
    // The camera's wall going left follows it ($158 behind, even), for y up to $40F0; with slot 11 in use, on at
    // $BEAA, or with slot 10 in use too, or slot 11 $14 or more on from it, at $BEB0
    0xbeba: (c, { ram }) => {
      CragsRoutines.wall(ram, WALL_LEFT, (c.x - 0x158) & 0xfffe, 0, 0x40f0)
      if (ram.w(slot(11)) === 0) return
      c.pc = 0xbeaa
      if (ram.w(slot(10)) !== 0 || signed(ram.w(slot(11)) - c.x) >= 0x14) c.pc = 0xbeb0
    },
    // From $158 on from the camera, the command before again (it waits)
    0xbef4: (c, { ram }) => { if (onScreen(c, ram) >= 0x158) c.pc = c.pc - 6 },
    // A guard's flash shown by slot 9 too; with $50 or less energy left, it has $50 again (up to $3802) or 1
    0xbff2: (c, { ram }) => {
      if (c.flash === 4) ram.setB(slot(9) + FLASH, 4)
      if (c.energy > 0x50) return
      c.energy = signed(c.x) >= 0x3802 ? 1 : 0x50
    },
    // While slot 7 is at $BE92, back 10 bytes (it waits)
    0xc072: (c, { ram }) => { if (ram.l(slot(7) + PC) === 0xbe92) c.pc = c.pc - 10 },
    // The guards gone: removed at the camera at $3612 (this one and slot 7), slot 9 on at $C212, slot 7 at $C0C8;
    // no wall going left, and the gate's flags cleared
    0xc096: (c, { ram }) => {
      ram.setW(c.at + REMOVE_X, 0x3612)
      ram.setW(c.at + REMOVE_Y, 0)
      ram.setW(slot(7) + REMOVE_X, 0x3612)
      ram.setW(slot(7) + REMOVE_Y, 0)
      ram.setL(slot(9) + PC, 0xc212)
      ram.setL(slot(7) + PC, 0xc0c8)
      ram.setB(GUARDS_OUT, 0)
      ram.setW(WALL_LEFT, 0)
      ram.setB(KILLED_28, 0)
    },
    // Walking right: at $38FA on it stops (on at $C5DA); beyond $17A on from the camera, on at $C522
    0xc4cc: (c, { ram }) => {
      if (signed(c.x) >= 0x38fa) c.pc = 0xc5da
      if (onScreen(c, ram) > 0x17a) c.pc = 0xc522
    },
    // Walking left: up to $386C it stops (on at $C5DA); within $16A of the camera, on at $C430
    0xc5be: (c, { ram }) => {
      if (signed(c.x) <= 0x386c) c.pc = 0xc5da
      if (onScreen(c, ram) <= 0x16a) c.pc = 0xc430
    },
    // Coming in at one of eight heights (the table at $C3E2): the first four from $3854 walking right (frame $37FAE,
    // on at $C3F2), the others from $392C walking left (frame $38FA4, on at $C4E8)
    0xc62e: (c, world) => {
      const { ram } = world
      const r = masked(world, 7) * 2
      c.y = ram.w(0xc3e2 + r)
      if (r < 8) {
        c.x = 0x3854
        c.frame = 0x37fae
        c.pc = 0xc3f2
      } else {
        c.x = 0x392c
        c.frame = 0x38fa4
        c.pc = 0xc4e8
      }
    },
    // Struck: 8 right when showing a frame from $37FAE to $38FA4; 3 down
    0xc66c: (c) => {
      const f = signedLong(c.frame)
      if (f <= 0x38fa4 && f >= 0x37fae) c.x = c.x + 8
      c.y = c.y + 3
    },
    // With the gate's guards out, on at $C6D6
    0xc688: (c, { ram }) => { if (ram.b(GUARDS_OUT)) c.pc = 0xc6d6 },
    // Its count ($1E into +$58); kill flag 27 set
    0xc81a: (c, { ram }) => {
      ram.setW(c.at + 0x58, 0x1e)
      ram.setB(KILLED_27, 1)
    },
    // Its count down: at 0 the ladder by the gate goes (its map bytes cleared; the sprite object on at $D37A, its
    // place-table flag 8 set), on at $C8A8, and a hero on the ladder falls (his colour darkened); before, with slot 1
    // free, by chance (1 in 8) on at $C77C
    0xc828: (c, world) => {
      const { ram } = world
      const n = signed(ram.w(c.at + 0x58) - 1)
      ram.setW(c.at + 0x58, n)
      if (n !== 0) {
        if (ram.w(slot(1)) === 0 && masked(world, 7) === 0) c.pc = 0xc77c
        return
      }
      clearLadder(world.setMap)
      ram.setL(OBJECT_SCRIPT, 0xd37a)
      ram.setB(OBJECT_FLAG_1, 1)
      c.pc = 0xc8a8
      if (!ram.b(ON_LADDER)) return
      ram.setB(FALLING, 1)
      ram.setW(FALL_STEPS, 0)
      ram.setW(FALL_352, 0)
      ram.setB(ON_LADDER, 0)
      ram.setB(HERO_346, 0)
      ram.setW(HERO_COLOUR_A, 0x20)
      ram.setW(HERO_COLOUR_B, 0x20)
    },
    // With the camera at $3780, or at $36AA from $4120 down, on at $C8E0
    0xc88a: (c, { ram }) => {
      const cx = ram.w(CAMERA_X)
      if (cx === 0x3780 || (cx === 0x36aa && signed(ram.w(CAMERA_Y)) >= 0x4120)) c.pc = 0xc8e0
    },
    // The sprite object come down to $40F8: its flag set
    0xc94a: (_c, { ram }) => { if (ram.w(OBJECT_Y) === 0x40f8) ram.setB(OBJECT_DOWN, 1) },
    // The sprite object, slot 1 and (in use) slot 2 one up and one left
    0xc99a: (_c, { ram }) => {
      for (const a of [OBJECT_X, OBJECT_Y, slot(1) + X, slot(1) + Y]) ram.setW(a, ram.w(a) - 1)
      if (ram.w(slot(2)) === 0) return
      for (const a of [slot(2) + X, slot(2) + Y]) ram.setW(a, ram.w(a) - 1)
    },
    // They rise: the sprite object on at $D246, slot 1 (and slot 2 in use) on at $C998
    0xc9be: (_c, { ram }) => CragsRoutines.rise(ram),
    // With the camera at $38AE, or at $373C below $4000, they rise and this one too (on at $C998)
    0xc9de: (c, { ram }) => {
      const cx = ram.w(CAMERA_X)
      if (cx === 0x38ae || (cx === 0x373c && signed(ram.w(CAMERA_Y)) > 0x4000)) {
        CragsRoutines.rise(ram)
        c.pc = 0xc998
      }
    },
    // Slot 2 on at $CCDC
    0xca88: (_c, { ram }) => ram.setL(slot(2) + PC, 0xccdc),
    // With the camera past $377E and slot 3 free, by chance (1 in 4) on at $CAB0
    0xca92: (c, world) => {
      const { ram } = world
      if (signed(ram.w(CAMERA_X)) <= 0x377e || ram.w(slot(3)) !== 0) return
      if (masked(world, 3) === 0) c.pc = 0xcab0
    },
    // Come down to $3FF1: at $4000, on at $CB16
    0xcb02: (c) => {
      if (signed(c.y) < 0x3ff1) return
      c.y = 0x4000
      c.pc = 0xcb16
    },
    // Four flyers (slots 3 to 6) given their paths (+$58) and speeds (+$5E) from the table at $CBF6
    0xcc54: (_c, { ram }) => {
      for (let n = 0; n < 4; n++) {
        const t = 0xcbf6 + n * 6
        ram.setL(slot(3 + n) + 0x58, ram.l(t))
        ram.setW(slot(3 + n) + 0x5e, ram.w(t + 4))
      }
    },
    // Flying along a path: x by its speed (+$5E), y by the next byte of the path (+$58): 30 goes back to the mark
    // (+$54), 20 marks the place and starts again from $CC0E, 50 ends it (on at $CB70)
    0xcc6e: (c, { ram }) => {
      c.x = c.x + ram.w(c.at + 0x5e)
      let p = ram.l(c.at + 0x58)
      for (let n = 0; n < 256; n++) {
        const d = ram.sb(p)
        p++
        if (d === 0x1e) {
          p = ram.l(c.at + 0x54)
        } else if (d === 0x14) {
          ram.setL(c.at + 0x54, p)
          p = 0xcc0e
        } else if (d === 0x32) {
          c.pc = 0xcb70
          return
        } else {
          c.y = c.y + d
          ram.setL(c.at + 0x58, p)
          return
        }
      }
    },
    // The sprite object on at $D246, slot 0 on at $C998, slot 2 at $CDBE
    0xccbc: (_c, { ram }) => {
      ram.setL(OBJECT_SCRIPT, 0xd246)
      ram.setL(slot(0) + PC, 0xc998)
      ram.setL(slot(2) + PC, 0xcdbe)
    },
    // The sprite object on at $D246; with slot 0 free on at $CCFE; $12 lines high it rises $10, else it goes 8 left
    0xcd98: (c, { ram }) => {
      ram.setL(OBJECT_SCRIPT, 0xd246)
      if (ram.w(slot(0)) === 0) c.pc = 0xccfe
      if (c.h === 0x12) c.y = c.y - 0x10
      else c.x = c.x - 8
    },
    // Come down to $3FE2: at $3FEE and 8 left, on at $CE20
    0xce0a: (c) => {
      if (signed(c.y) < 0x3fe2) return
      c.pc = 0xce20
      c.y = 0x3fee
      c.x = c.x - 8
    },
    // With the camera past $38DA, it comes in at random: from the places at $CE8C (on at $D038) or $CE84 (on at
    // $CEAA), the heights at $CE94
    0xcfa6: (c, world) => {
      if (signed(world.ram.w(CAMERA_X)) <= 0x38da) return
      if (masked(world, 1)) CragsRoutines.comeIn(c, world, 0xce8c, 0xd038)
      else CragsRoutines.comeIn(c, world, 0xce84, 0xceaa)
    },
    0xcfea: (c, world) => {
      if (signed(world.ram.w(CAMERA_X)) <= 0x38da) return
      if (masked(world, 1)) CragsRoutines.comeIn(c, world, 0xce84, 0xceaa)
      else CragsRoutines.comeIn(c, world, 0xce8c, 0xd038)
    },
    // With slot 11 in use, on at $D15C
    0xd188: (c, { ram }) => { if (ram.w(slot(11)) !== 0) c.pc = 0xd15c }
  }

  /** One of the camera's walls: its x and the camera's y range it holds for. */
  static wall (ram: Ram, at: number, x: number, from: number, to: number): void {
    ram.setW(at, x)
    ram.setW(at + 2, from)
    ram.setW(at + 4, to)
  }

  /** A climber ($B300): with the slot given free and $58 to $5C below the camera, by chance (1 in 4) on. */
  static climber (c: Creature, world: CreatureWorld, free: number, to: number): void {
    const { ram } = world
    if (ram.w(free) !== 0) return
    const dy = signed(c.y - ram.w(CAMERA_Y))
    if (dy < 0x58 || dy > 0x5c) return
    if (masked(world, 3) === 0) c.pc = to
  }

  /** The giant's keeper ($B5A8). */
  static keeper (ram: Ram): void {
    const giant = slot(3)
    if (!ram.b(giant + FLASH)) return
    ram.setW(giant + 0xa, 0x7800)
    if (signedLong(ram.l(giant + PC)) >= 0xb7aa || ram.b(FULL_REACH)) return
    if (ram.w(slot(0)) === 0) {
      ram.setL(giant + PC, 0xb7aa)
      ram.setW(giant + Y, 0x41b2)
    }
    ram.setB(giant + FLASH, 4)
  }

  /** The rise ($C9BE): the sprite object on at $D246, slot 1 (and slot 2 in use) on at $C998. */
  static rise (ram: Ram): void {
    ram.setL(OBJECT_SCRIPT, 0xd246)
    ram.setL(slot(1) + PC, 0xc998)
    if (ram.w(slot(2)) !== 0) ram.setL(slot(2) + PC, 0xc998)
  }

  /** Coming in ($CFBE, $D002): x from one of four in the table given, y from one of four at $CE94, and on. */
  static comeIn (c: Creature, world: CreatureWorld, xs: number, to: number): void {
    const { ram } = world
    c.x = ram.w(xs + masked(world, 3) * 2)
    c.y = ram.w(0xce94 + masked(world, 3) * 2)
    c.pc = to
  }
}
