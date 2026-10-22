import type { Creature } from './Creature.ts'
import type { CreatureWorld, Routine } from './Creatures.ts'
import type { Ram } from './Ram.ts'

/** The game's variables these routines use, in the original's memory. */
const CAMERA_X = 0x2be
const CAMERA_Y = 0x2c0
/** The hero's frame pointer, its step count, and the way he faces (1 right, 0 left) */
const HERO_FRAME = 0x2d6
const HERO_STEPS = 0x2d8
const FACING = 0x2d9
/** The hero: $344 and $346 (his action's state), jumping ($349), carried (1 left), falling ($34F), his fall's steps
 * ($350, $352), ducking ($355), the item in use ($357: 1 the fist), on a ladder ($3C4), and set when his punch is out
 * at its full reach ($43646) */
const HERO_344 = 0x344
const HERO_346 = 0x346
const JUMPING = 0x349
const CARRIED = 0x34c
const FALLING = 0x34f
const FALL_STEPS = 0x350
const FALL_352 = 0x352
const DUCKING = 0x355
const ITEM_USED = 0x357
const ON_LADDER = 0x3c4
const FULL_REACH = 0x38f
/** The hero held by the lift: his jumps end in falls ($3B0), $3B1 to $3B5, and his feet off the ground's rule ($3B6) */
const LIFT_FLAGS = [0x3b0, 0x3b2, 0x3b3, 0x3b1, 0x3b4, 0x3b6]
const LIFT_CARRY = 0x3b5
const ON_LIFT = 0x3b6
/** The camera's walls: going left (x, then its y range) and going right */
const WALL_LEFT = 0x3b8
const WALL_RIGHT = 0x3be
/** The lift's rise (counted down by 2 a frame) */
const LIFT_RISE = 0x432
/** Two places the place's scripts keep (x, then y): the cage ($434) and what hangs from it ($438) */
const CAGE = 0x434
const HANGING = 0x438
/** Barloom's flags: the three switches' counts ($444, $445, $446) and ways ($447, $448), the hanging thing caught
 * ($449), the cage's state ($44A: -1 down, 1 at its stop, 3 fallen), the gate's lift raised ($44B), $44C, $44D (which
 * way the beams go), $44E, $450, $451 (the floor broken), Barloom met ($452), $457 */
const COUNT_A = 0x444
const COUNT_B = 0x445
const COUNT_C = 0x446
const WAY_A = 0x447
const WAY_B = 0x448
const CAUGHT = 0x449
const CAGE_STATE = 0x44a
const GATE_RAISED = 0x44b
const BARLOOM_44C = 0x44c
const BEAMS_WAY = 0x44d
const BEAMS_STRUCK = 0x44e
const BARLOOM_450 = 0x450
const FLOOR_BROKEN = 0x451
const MET = 0x452
const BARLOOM_457 = 0x457
/** A flag Karamoon's object reads ($44D18): set once the gate's guard is gone */
const GATE_FLAG = 0x442
/** The sprite object: its x, y, hittable byte, and the place of its script */
const OBJECT_X = 0xb1a
const OBJECT_Y = 0xb1c
const OBJECT_HITTABLE = 0xb21
const OBJECT_SCRIPT = 0xb22
/** Kill flags 33 and 34 */
const KILLED_33 = 0xb7d
const KILLED_34 = 0xb7e
/** The joystick's way (1 left, -1 right) */
const JOY_X = 0xbb2
/** The tune playing (the music player is asked for it at $F3C6) */
const TUNE = 0xbc0
/** The hero's sprite colours in the two copper lists */
const HERO_COLOUR_A = 0xdb8
const HERO_COLOUR_B = 0x1170
/** The map's bytes (at $4D800, 32 to a column): the steps the first switch lays ($4DC2D on), the floor ($4EC95 to
 * $4EC9A), the one the cage's way reads ($4DC8D) */
const STEPS_TILES = 0x4dc2d
const FLOOR_TILES = 0x4ec95
const CAGE_TILE = 0x4dc8d
/** The ground's heights of tiles $A6 and $AE (16 bytes each, from $5125C) */
const HEIGHTS_A6 = 0x513bc
const HEIGHTS_AE = 0x5143c

/** A slot's address: slot n is at $466 + n x $7A; and its fields */
const slot = (n: number): number => 0x466 + n * 0x7a
const X = 0
const Y = 2
const ENERGY = 0xa
const PC = 0xc
const FRAME = 0x10

/** What Barloom's routines need beyond the creatures' world: the ground's heights and the map's tiles by their
 * addresses in the original, and the camera raised with the hero on the lift (the original's $3736 through $BF2); not
 * yet given by the remake's world: without them nothing changes and the map reads 0 */
interface BarloomWorld extends CreatureWorld {
  setHeight?: (address: number, height: number) => void
  tile?: (address: number) => number
  raise?: (lines: number) => void
}

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16
/** A long as a signed number. */
const signedLong = (v: number): number => v | 0
/** The creature's x less the camera's, as the original's word arithmetic has it. */
const onScreen = (c: Creature, ram: Ram): number => signed(c.x - ram.w(CAMERA_X))
/** A random number from the original's random numbers, masked. */
const masked = (world: CreatureWorld, mask: number): number => world.random() & mask
/** Ask for a tune, as the place's code does (into $BC0 and the music player); unless playing, when said. */
const tune = (world: CreatureWorld, n: number, always = true): void => {
  if (!always && world.ram.b(TUNE) === n) return
  world.ram.setB(TUNE, n)
  world.tune(n)
}
/** One of the camera's walls: its x and the camera's y range it holds for. */
const wall = (ram: Ram, at: number, x: number, from: number, to: number): void => {
  ram.setW(at, x)
  ram.setW(at + 2, from)
  ram.setW(at + 4, to)
}
/** Sixteen ground heights from a table ($5672 through $C12). */
const heights = (world: CreatureWorld, from: number, to: number): void => {
  for (let i = 0; i < 16; i++) (world as BarloomWorld).setHeight?.(to + i, world.ram.b(from + i))
}
/** The hero falls from where he is ($34F set, its steps cleared). */
const fall = (ram: Ram): void => {
  ram.setB(FALLING, 1)
  ram.setW(FALL_STEPS, 0)
  ram.setW(FALL_352, 0)
}
/** The hero's punch at its full reach with the fist: it does nothing to the switches. */
const fullReach = (ram: Ram): boolean => ram.b(ITEM_USED) === 1 && ram.b(FULL_REACH) !== 0
/** A struck thing that cannot be killed: its energy $78 again. */
const restore = (c: Creature, ram: Ram): void => ram.setW(c.at + ENERGY, 0x7800)

/**
 * Barloom's creature routines (his crags and the tower share them; notes/creatures.md), written again: each keyed by
 * its address in the original.
 */
export class BarloomRoutines {
  static readonly ROUTINES: Record<number, Routine> = {
    // Slots 1 and 2 as one: a hit on either flashes both and gives both its energy
    0xb2c6: (_c, { ram }) => {
      const a = slot(1)
      const b = slot(2)
      if (ram.b(a + 0xb) === 4) {
        ram.setB(b + 0xb, 4)
        ram.setB(b + ENERGY, ram.b(a + ENERGY))
      } else if (ram.b(b + 0xb) === 4) {
        ram.setB(a + 0xb, 4)
        ram.setB(a + ENERGY, ram.b(b + ENERGY))
      }
    },
    // Struck, or once $457 is set: $457 set, on at $B328, tune 3 (unless playing)
    0xb2fc: (c, world) => {
      const { ram } = world
      if (!c.flash && !ram.b(BARLOOM_457)) return
      ram.setB(BARLOOM_457, 1)
      c.pc = 0xb328
      tune(world, 3, false)
    },
    // Barloom's choice: near the camera ($104 on) by chance (3 in 4, and further than $B2 by chance) he walks
    // right (on at $B3D8, slot 2 at $B47A, up to $3110); else he walks left (on at $B410, slot 2 at $B4B2, from
    // $3050 on); else by chance (out of 128) from $65 on, with slots 4 and 5 free, he throws (on at $B3CA), up to
    // $30 with slot 3 free he calls (on at $B3C2, slot 2 at $B44E)
    0xb332: (c, world) => {
      const { ram } = world
      const d = onScreen(c, ram)
      const x = signed(c.x)
      const choose = (): void => {
        const r = masked(world, 0x7f)
        if (r >= 0x65) {
          if (ram.w(slot(5)) !== 0 || ram.w(slot(4)) !== 0) return
          c.pc = 0xb3ca
        } else if (r <= 0x30) {
          if (ram.w(slot(3)) !== 0) return
          ram.setL(slot(2) + PC, 0xb44e)
          c.pc = 0xb3c2
        }
      }
      const right = (): void => {
        if (x >= 0x3110) return choose()
        ram.setL(slot(2) + PC, 0xb47a)
        c.pc = 0xb3d8
      }
      const left = (): void => {
        if (x <= 0x3050) return choose()
        ram.setL(slot(2) + PC, 0xb4b2)
        c.pc = 0xb410
      }
      if (d >= 0x104) return left()
      const r = masked(world, 3)
      if (r === 0) return left()
      if (r === 3) return right()
      if (masked(world, 3) !== 0 && d >= 0xb2) return right()
      choose()
    },
    // Slots 0 and 2 on at $B752, the sprite object hittable, tune 2
    0xb676: (_c, world) => {
      const { ram } = world
      ram.setL(slot(0) + PC, 0xb752)
      ram.setL(slot(2) + PC, 0xb752)
      ram.setB(OBJECT_HITTABLE, 0)
      tune(world, 2)
    },
    // Slot 1 on at $B632
    0xb938: (_c, { ram }) => ram.setL(slot(1) + PC, 0xb632),
    // Its way (+$5A) right (1) or left (-1), on at $B992
    0xb976: (c, { ram }) => {
      ram.setW(c.at + 0x5a, 1)
      c.pc = 0xb992
    },
    0xb986: (c, { ram }) => {
      ram.setW(c.at + 0x5a, 0xffff)
      c.pc = 0xb992
    },
    // Walking right: beyond $17A on from the camera on at $BAA6; past the end of its way (by +$5A: $4460 right, $41C0
    // up, $41F0 none) on at $BBC0
    0xba6c: (c, { ram }) => {
      if (onScreen(c, ram) > 0x17a) {
        c.pc = 0xbaa6
        return
      }
      const way = ram.sw(c.at + 0x5a)
      const past = way > 0 ? signed(c.x) > 0x4460 : way < 0 ? signed(c.y) < 0x41c0 : signed(c.x) > 0x41f0
      if (past) c.pc = 0xbbc0
    },
    // Walking left: within $16A of the camera on at $B996; past the end of its way ($4330 right; $4570, or above
    // $41C0, up; $4120 none) on at $BBC0
    0xbb7c: (c, { ram }) => {
      if (onScreen(c, ram) <= 0x16a) {
        c.pc = 0xb996
        return
      }
      const way = ram.sw(c.at + 0x5a)
      const x = signed(c.x)
      const past = way > 0 ? x <= 0x4330 : way < 0 ? x <= 0x4570 || signed(c.y) < 0x41c0 : x <= 0x4120
      if (past) c.pc = 0xbbc0
    },
    // Coming in again (tune 3 unless playing) at one of four places of its way's table ($B952 right, the camera
    // $41B4 to $42EA; $B962 up, from $43F0; $B942 none, $3FC4 to $4056), on at $B996; elsewhere, on at $BCBC
    0xbbfe: (c, world) => {
      const { ram } = world
      tune(world, 3, false)
      const r = masked(world, 3) * 4
      const way = ram.sw(c.at + 0x5a)
      const cx = signed(ram.w(CAMERA_X))
      let table = 0
      if (way < 0) {
        if (cx >= 0x43f0) {
          table = 0xb962
          ram.setW(c.at + 0x5a, 0xffff)
        }
      } else if (way === 0) {
        if (cx >= 0x3fc4 && cx <= 0x4056) table = 0xb942
      } else if (cx >= 0x41b4 && cx <= 0x42ea) {
        table = 0xb952
        ram.setW(c.at + 0x5a, 1)
      }
      if (!table) {
        c.pc = 0xbcbc
        return
      }
      ram.setL(c.at, ram.l(table + r))
      c.pc = 0xb996
    },
    // Once Barloom has been met, on at $BD2E
    0xbcc8: (c, { ram }) => { if (ram.b(MET)) c.pc = 0xbd2e },
    // By chance (1 in 2) on at $BD72; else from $168 on from the camera on at $BDB8
    0xbd96: (c, world) => {
      if (masked(world, 1) === 0) c.pc = 0xbd72
      else if (onScreen(c, world.ram) >= 0x168) c.pc = 0xbdb8
    },
    // By chance (1 in 2) on at $BE1C; else within $168 of the camera on at $BD30
    0xbdfa: (c, world) => {
      if (masked(world, 1) === 0) c.pc = 0xbe1c
      else if (onScreen(c, world.ram) <= 0x168) c.pc = 0xbd30
    },
    // Slot 4 on at $BF8E at $4271, slot 5 on at $BFCA
    0xbe40: (_c, { ram }) => {
      ram.setL(slot(4) + PC, 0xbf8e)
      ram.setW(slot(4) + Y, 0x4271)
      ram.setL(slot(5) + PC, 0xbfca)
    },
    // Struck, or (before Barloom is met) with the camera at $40C4 to $411E from $41F6 down: up at $4271, on at $BEC4,
    // slot 5 on at $BFCA
    0xbe8c: (c, { ram }) => {
      if (!c.flash) {
        if (ram.b(MET)) return
        const cx = signed(ram.w(CAMERA_X))
        if (cx > 0x411e || cx < 0x40c4 || signed(ram.w(CAMERA_Y)) < 0x41f6) return
      }
      c.pc = 0xbec4
      c.y = 0x4271
      ram.setL(slot(5) + PC, 0xbfca)
    },
    // Slot 0 flashes a frame
    0xbf48: (_c, { ram }) => ram.setB(slot(0) + 0xb, 1),
    // Barloom met: slot 2 on at $C03A, slot 3 on at $BCD4
    0xbf50: (_c, { ram }) => {
      ram.setL(slot(2) + PC, 0xc03a)
      ram.setB(MET, 1)
      ram.setL(slot(3) + PC, 0xbcd4)
    },
    // Before he is met, the camera's wall going left at $40A2 for y $41CC to $4240; after, 8 on and on at $C060
    0xc018: (c, { ram }) => {
      if (!ram.b(MET)) {
        wall(ram, WALL_LEFT, 0x40a2, 0x41cc, 0x4240)
        return
      }
      c.x = c.x + 8
      c.pc = 0xc060
    },
    // No wall going left
    0xc06e: (_c, { ram }) => ram.setW(WALL_LEFT, 0),
    // The first switch struck (not by the fist at its full reach): it turns (+$58), off (on at $C0EE) or on (on at
    // $C0C8, and unless $450 is set the steps laid: six map bytes from $4DC2D by the table at $C11E)
    0xc07e: (c, world) => {
      const { ram } = world
      if (!c.flash) return
      restore(c, ram)
      if (fullReach(ram)) return
      const on = BarloomRoutines.turn(c, ram)
      if (!on) {
        c.pc = 0xc0ee
        return
      }
      c.pc = 0xc0c8
      if (ram.b(BARLOOM_450)) return
      let at = STEPS_TILES
      for (let n = 0; n < 6; n++) {
        world.setMap(at, ram.b(0xc11e + n * 2))
        at += ram.b(0xc11e + n * 2 + 1)
      }
    },
    // A switch's rest: unstruck on at $C074 (or $C12A, $C488, $C562); its energy $78 again
    0xc10c: (c, { ram }) => BarloomRoutines.rest(c, ram, 0xc074),
    0xc1f0: (c, { ram }) => BarloomRoutines.rest(c, ram, 0xc12a),
    0xc536: (c, { ram }) => BarloomRoutines.rest(c, ram, 0xc488),
    0xc610: (c, { ram }) => BarloomRoutines.rest(c, ram, 0xc562),
    // The second switch struck: it turns, off (on at $C1D2) or on (on at $C1AC): the first time, the floor breaks
    // (the sprite object on at $DF56, the floor's map bytes cleared) and a hero on the ladder falls
    0xc134: (c, world) => {
      const { ram } = world
      if (!c.flash) return
      restore(c, ram)
      if (fullReach(ram)) return
      if (!BarloomRoutines.turn(c, ram)) {
        c.pc = 0xc1d2
        return
      }
      c.pc = 0xc1ac
      if (ram.b(FLOOR_BROKEN)) return
      ram.setB(FLOOR_BROKEN, 1)
      ram.setL(OBJECT_SCRIPT, 0xdf56)
      for (let i = 0; i < 6; i++) world.setMap(FLOOR_TILES + i, 0)
      if (!ram.b(ON_LADDER)) return
      fall(ram)
      ram.setB(ON_LADDER, 0)
      ram.setB(HERO_346, 0)
      ram.setW(HERO_COLOUR_A, 0x20)
      ram.setW(HERO_COLOUR_B, 0x20)
    },
    // With the camera at $336E, on at $C21A
    0xc20c: (c, { ram }) => { if (ram.w(CAMERA_X) === 0x336e) c.pc = 0xc21a },
    // The slot its script's spawn at $C2A0 fills: the next one, or the first
    0xc2b4: (_c, { ram }) => ram.setW(0xc2a2, ram.w(0xc2a2) + 0x7a),
    0xc2be: (_c, { ram }) => ram.setW(0xc2a2, 0),
    // The pieces (slots 0 to 5) set out from the table at $C304 about it
    0xc2c8: (c, { ram }) => BarloomRoutines.pieces(c, ram, 0xc304, 0, 6),
    // A piece flying: its frame by the table at $DA6C (from slot 4 on $DAA0) every 3 frames (+$54 along it), x by
    // +$5A every +$59 frames, y by the table at $DA12 (+$56) until a $32 (on at $C2B2)
    0xc3a6: (c, { ram }) => BarloomRoutines.fly(c, ram, slot(4), false, 0xc2b2),
    // The beam's tile laid (+$58, the next one $20 on); with the camera at $3F00, the hero neither falling nor
    // jumping and the camera from $3400 on, he falls
    0xc44a: (c, world) => {
      const { ram } = world
      world.setMap(ram.l(c.at + 0x58), 0x82)
      ram.setW(c.at + 0x5a, ram.w(c.at + 0x5a) + 0x20)
      if (ram.w(CAMERA_Y) !== 0x3f00 || ram.b(FALLING) || ram.b(JUMPING)) return
      if (signed(ram.w(CAMERA_X)) >= 0x3400) fall(ram)
    },
    // The beams' switches struck: on, the first time either is struck, the beams go (by their way, $44D: slot 11 at
    // $3590 on at $C42C, or the sprite object at $3E00 on at $E04A)
    0xc492: (c, { ram }) => BarloomRoutines.beams(c, ram, (w) => w > 0, 0xc518, 0xc4f2),
    0xc56c: (c, { ram }) => BarloomRoutines.beams(c, ram, (w) => w < 0, 0xc5f2, 0xc5cc),
    // The camera's wall going right at $34BE for y up to $3F60; slot 11's beam from the map's $4DFA4
    0xc548: (_c, { ram }) => {
      wall(ram, WALL_RIGHT, 0x34be, 0, 0x3f60)
      ram.setL(slot(11) + 0x58, 0x4dfa4)
    },
    // The third switch's counts cleared; turned, it sets the cage going
    0xc630: (c, { ram }) => {
      ram.setW(COUNT_A, 0)
      if (ram.b(COUNT_C) & 1) BarloomRoutines.cageSwitch(c, ram)
    },
    // The third switch struck (with slot 5 at $C8D0): its count on, and the cage's switch by it
    0xc680: (c, { ram }) => {
      if (!c.flash) return
      restore(c, ram)
      if (fullReach(ram) || ram.l(slot(5) + PC) !== 0xc8d0) return
      ram.setB(COUNT_C, ram.b(COUNT_C) + 1)
      BarloomRoutines.cageSwitch(c, ram)
    },
    // A switch at rest: unstruck on at $C626 (or $C706, $C7BE), struck its energy $78 again
    0xc6f2: (c, { ram }) => BarloomRoutines.still(c, ram, 0xc626),
    0xc7aa: (c, { ram }) => BarloomRoutines.still(c, ram, 0xc706),
    0xc862: (c, { ram }) => BarloomRoutines.still(c, ram, 0xc7be),
    // The cage's switches struck: their counts on, setting the way it moves (-1, 0, 1, 0)
    0xc74e: (c, { ram }) => BarloomRoutines.waySwitch(c, ram, COUNT_A, WAY_A, [0xc710, 0xc724, 0xc732, 0xc740]),
    0xc806: (c, { ram }) => BarloomRoutines.waySwitch(c, ram, COUNT_B, WAY_B, [0xc7c8, 0xc7dc, 0xc7ea, 0xc7f8]),
    // By the cage: x $3118 on by the cage's x (its low 4 bits, one on)
    0xc880: (c, { ram }) => { c.x = ((ram.w(CAGE) + 1) & 0xf) + 0x3118 },
    // The cage's parts with it: slot 9 (with energy) at the hanging place, the sprite object $6F before it, slot 5
    // at it, this one 8 on and $E5 above
    0xc89c: (c, { ram }) => {
      if (ram.sb(slot(9) + ENERGY) > 0) ram.setL(slot(9), ram.l(HANGING))
      const x = ram.w(CAGE)
      ram.setW(OBJECT_X, x - 0x6f)
      ram.setL(slot(5), ram.l(CAGE))
      c.x = x + 8
      c.y = ram.w(CAGE + 2) - 0xe5
    },
    // Slot 9 at $4086, 0 to $2D before the cage and 6 to $10 below it: caught
    0xc8ea: (_c, { ram }) => {
      const s = slot(9)
      if (ram.w(s + Y) !== 0x4086) return
      const dx = signed(ram.w(CAGE) - ram.w(s + X))
      if (dx < 0 || dx > 0x2d) return
      const dy = signed(ram.w(s + Y) - ram.w(CAGE + 2))
      if (dy >= 6 && dy <= 0x10) ram.setB(CAUGHT, 1)
    },
    // Caught: slot 9 on at $CA64
    0xc934: (_c, { ram }) => {
      if (!ram.b(CAUGHT)) return
      ram.setB(CAUGHT, 0)
      ram.setL(slot(9) + 0xc, 0xca64)
    },
    // With the camera at $32A0, on at $C960
    0xc952: (c, { ram }) => { if (ram.w(CAMERA_X) === 0x32a0) c.pc = 0xc960 },
    // Its frames' table (+$54) and count (+$58)
    0xca08: (c, { ram }) => {
      ram.setL(c.at + 0x54, 0x40088)
      ram.setW(c.at + 0x58, 0x2e)
    },
    0xca18: (c, { ram }) => {
      ram.setL(c.at + 0x54, 0x4020a)
      ram.setW(c.at + 0x58, 0x2b)
    },
    // By the cage's state: down on at $CDB2, fallen on at $CA58 (at the hanging place), at its stop on at $CDBC
    0xca32: (c, { ram }) => {
      const s = ram.sb(CAGE_STATE)
      if (s === 0) return
      if (s < 0) c.pc = 0xcdb2
      else if (s === 3) {
        c.pc = 0xca58
        ram.setL(c.at, ram.l(HANGING))
      } else c.pc = 0xcdbc
    },
    // The hanging thing falls: held (+$5A frames, going down one every other frame) then let go (on at $CA6E); else
    // down by the table at $CAFE (+$58 along it, a $32 holding at 1), held $50 frames from $40A6 over the cage's
    // gap ($3132 to $3168), else stopping at $4086 (on at $CA28; at the cage's stop $405C on at $CB18, the cage
    // at its stop)
    0xca72: (c, { ram }) => {
      const hold = ram.w(c.at + 0x5a)
      if (hold !== 0) {
        const n = (hold - 1) & 0xffff
        ram.setW(c.at + 0x5a, n)
        if (n === 0) {
          c.pc = 0xca6e
          ram.setW(HANGING, 0)
        }
        if (n & 1) ram.setW(HANGING + 2, ram.w(HANGING + 2) + 1)
        return
      }
      const i = ram.w(c.at + 0x58)
      let d = ram.b(0xcafe + signed(i))
      if (d === 0x32) d = 1
      else ram.setW(c.at + 0x58, i + 1)
      ram.setW(HANGING + 2, ram.w(HANGING + 2) + d)
      const hx = ram.sw(HANGING)
      const hy = ram.sw(HANGING + 2)
      if (hx >= 0x3132 && hx <= 0x3168) {
        if (hy >= 0x40a6) ram.setW(c.at + 0x5a, 0x50)
        return
      }
      if (hy < 0x4086) return
      ram.setW(HANGING + 2, 0x4086)
      c.pc = 0xca28
      if (ram.w(CAGE + 2) === 0x405c) {
        c.pc = 0xcb18
        ram.setB(CAGE_STATE, 1)
      }
      ram.setW(c.at + 0x58, 0)
    },
    // The slot its script's spawn at $CB2A fills: the next one, or slot 6
    0xcb5a: (_c, { ram }) => ram.setW(0xcb2c, ram.w(0xcb2c) + 0x7a),
    0xcb64: (_c, { ram }) => ram.setW(0xcb2c, 0x2dc),
    // The hanging thing and this one $16 on and $15 down (as longs)
    0xcb6e: (c, { ram }) => {
      ram.setL(HANGING, (ram.l(HANGING) + 0x160015) >>> 0)
      ram.setL(c.at, (ram.l(c.at) + 0x160015) >>> 0)
    },
    // The pieces (slots 6 to 11) set out from the table at $CBAA about it
    0xcb7e: (c, { ram }) => {
      for (let n = 0; n < 6; n++) {
        const s = slot(6 + n)
        const t = 0xcbaa + n * 10
        ram.setW(s + X, c.x + ram.w(t))
        ram.setW(s + Y, c.y + ram.w(t + 2))
        ram.setW(s + 0x56, ram.w(t + 4))
        ram.setW(s + 0x58, ram.w(t + 6))
        ram.setW(s + 0x5a, ram.w(t + 8))
      }
    },
    // A piece falling: x by +$5A every +$59 frames, y by the table at $CBE6 (+$56) until a $32 (on at $CA70); slot 9
    // takes the hanging place with it
    0xcc66: (c, { ram }) => {
      const a = c.at
      const t = (ram.b(a + 0x58) - 1) & 0xff
      ram.setB(a + 0x58, t)
      if (t === 0) {
        ram.setB(a + 0x58, ram.b(a + 0x59))
        const dx = ram.sb(a + 0x5a)
        c.x = c.x + dx
        if (a === slot(9)) ram.setW(HANGING, ram.w(HANGING) + dx)
      }
      const i = ram.w(a + 0x56)
      const dy = ram.sb(0xcbe6 + signed(i))
      if (dy === 0x32) {
        c.pc = 0xca70
        return
      }
      c.y = c.y + dy
      if (a === slot(9)) ram.setW(HANGING + 2, ram.w(HANGING + 2) + dy)
      ram.setW(a + 0x56, i + 1)
    },
    // The hanging place cleared
    0xcdac: (_c, { ram }) => ram.setL(HANGING, 0),
    // What the hero pushes: on the floor ($40AA down) short of $33C2, at $193/$194 on from the camera it goes 2
    // right with the hero pushing right, at $16A/$16B 2 left with him pushing left; at the hanging place; over the
    // gap ($313E to $317F, or with the cage's tile $31FE to $3240) it falls (on at $CEFC with slot 7 in use and not
    // of kill number 3, else $CEC8). At $33C2 it stops, and with slot 4 at $409E the cage goes down (on at $CF12,
    // tiles $A6 and $AE given the heights at $CE88)
    0xcdcc: (c, world) => {
      const { ram } = world
      const atPlace = (): void => {
        ram.setL(c.at, ram.l(HANGING))
        const x = signed(c.x)
        if (x < 0x313e) return
        if (x >= 0x3180) {
          if (tileAt(world, CAGE_TILE) === 0 || x < 0x31fe || x > 0x3240) return
        }
        c.pc = ram.w(slot(7)) !== 0 && ram.w(slot(7) + 0x60) !== 3 ? 0xcefc : 0xcec8
      }
      if (signed(c.y) >= 0x40aa) {
        if (signed(c.x) >= 0x33c2) {
          ram.setW(HANGING, 0x33c2)
          c.x = 0x33c2
          if (ram.w(slot(4) + Y) !== 0x409e) return atPlace()
          c.pc = 0xcf12
          ram.setB(CAGE_STATE, 0xff)
          heights(world, 0xce88, HEIGHTS_A6)
          heights(world, 0xce98, HEIGHTS_AE)
          return
        }
        if (signed(ram.w(CAMERA_Y)) >= 0x4040) {
          const d = onScreen(c, ram)
          if (d === 0x194 || d === 0x193) {
            if (ram.sb(JOY_X) < 0) ram.setW(HANGING, ram.w(HANGING) + 2)
          } else if (d === 0x16a || d === 0x16b) {
            if (ram.sb(JOY_X) > 0) ram.setW(HANGING, ram.w(HANGING) - 2)
          }
        }
      }
      atPlace()
    },
    // The lift rises 2 (and the camera with the hero on it)
    0xcfce: (_c, world) => {
      const { ram } = world
      ram.setW(LIFT_RISE, ram.w(LIFT_RISE) - 2)
      if (ram.b(ON_LIFT)) (world as BarloomWorld).raise?.(2)
    },
    // On the lift, the hero carried left
    0xcfea: (_c, { ram }) => {
      if (!ram.b(ON_LIFT)) return
      ram.setB(LIFT_CARRY, 1)
      ram.setB(CARRIED, 1)
    },
    // Off the lift
    0xcffe: (_c, { ram }) => {
      for (const a of [LIFT_CARRY, CARRIED, ...LIFT_FLAGS]) ram.setB(a, 0)
    },
    // The lift takes the hero: with the camera at $317E to $318E and $4040, he is held by it (not jumping, not
    // falling); not ducking nor busy and facing right, his frame turned ($9ED4). Elsewhere (or facing left), on at
    // $CFA8: slot 5 at $D0C0, slot 2 at $D102, slot 3 at $D0E8
    0xd022: (c, { ram }) => {
      const cx = signed(ram.w(CAMERA_X))
      if (cx <= 0x318e && cx >= 0x317e && ram.w(CAMERA_Y) === 0x4040) {
        for (const a of LIFT_FLAGS) ram.setB(a, 1)
        ram.setB(JUMPING, 0)
        ram.setB(FALLING, 0)
        if (ram.b(DUCKING) || ram.b(HERO_346)) return
        if (ram.b(FACING)) {
          ram.setW(HERO_FRAME, 0x9ed4)
          ram.setB(HERO_STEPS, 2)
          ram.setB(HERO_346, 2)
          ram.setB(HERO_344, 2)
          return
        }
      }
      c.pc = 0xcfa8
      ram.setL(slot(5) + PC, 0xd0c0)
      ram.setL(slot(2) + PC, 0xd102)
      ram.setL(slot(3) + PC, 0xd0e8)
    },
    // The camera's wall going left at $3200 for y up to $4000
    0xd0ae: (_c, { ram }) => wall(ram, WALL_LEFT, 0x3200, 0, 0x4000),
    // A guard on the bridge: from $365A on, with the camera up to $359E on at $D2B8; off the screen ($222 on from
    // the camera) it comes again ($D2F4)
    0xd2d4: (c, { ram }) => {
      if (signed(c.x) >= 0x365a) {
        if (signed(ram.w(CAMERA_X)) > 0x359e) return BarloomRoutines.guardAgain(c, ram)
        c.pc = 0xd2b8
      }
      if (onScreen(c, ram) >= 0x222) BarloomRoutines.guardAgain(c, ram)
    },
    0xd2e6: (c, { ram }) => { if (onScreen(c, ram) >= 0x222) BarloomRoutines.guardAgain(c, ram) },
    0xd2f4: (c, { ram }) => BarloomRoutines.guardAgain(c, ram),
    // Unless the cage is down or the camera is at $33AC, on at $D91E
    0xd324: (c, { ram }) => {
      if (ram.sb(CAGE_STATE) < 0 || ram.w(CAMERA_X) !== 0x33ac) c.pc = 0xd91e
    },
    // Slot 7 on at $C9CE, slot 0 at $D5BC
    0xd338: (_c, { ram }) => {
      ram.setL(slot(7) + PC, 0xc9ce)
      ram.setL(slot(0) + PC, 0xd5bc)
    },
    // The gate's lift up ($40A7, slot 4 on at $D52E) or down ($40A8, on at $D562)
    0xd34a: (_c, { ram }) => BarloomRoutines.gate(ram, true),
    0xd3f0: (_c, { ram }) => BarloomRoutines.gate(ram, false),
    // Raised, frame $3E6AA at $409E, $22 high; with the cage fallen, the lift at 2, slot 2 at $3F98, slot 3 at $407D
    0xd412: (c, { ram }) => {
      if (ram.b(GATE_RAISED)) {
        c.frame = 0x3e6aa
        c.y = 0x409e
        c.h = 0x22
      }
      if (ram.b(CAGE_STATE) !== 3) return
      ram.setW(LIFT_RISE, 2)
      ram.setW(slot(2) + Y, 0x3f98)
      ram.setW(slot(3) + Y, 0x407d)
    },
    // The gate's lift under the hero: with the camera at $3240 to $3280 or $3286 to $32BE from $4024 down, by the
    // hero's fall onto it it goes down ($409E or $409D, on at $D5A4 or $D596; slot 9 at $3C580 lets the cage fall:
    // slot 9 on at $CF24, tiles $A6 and $AE given the heights at $CEA8) or up again ($40A7 or $40A8)
    0xd448: (c, world) => {
      const { ram } = world
      const cx = signed(ram.w(CAMERA_X))
      const cy = signed(ram.w(CAMERA_Y))
      if (cx < 0x3240) return
      const falling = ram.b(FALLING) !== 0
      const steps = ram.sw(FALL_352)
      const y = c.y
      if (cx <= 0x3280) {
        if (cy < 0x4026 || y === 0x409e) return
        if (falling && steps >= 0x10) {
          c.y = 0x409e
          c.pc = 0xd5a4
          return
        }
        c.y = 0x40a7
        c.pc = 0xd52e
        ram.setB(GATE_RAISED, 1)
        return
      }
      if (cx < 0x3286 || cx > 0x32be || cy < 0x4024) return
      const nine = ram.l(slot(9) + FRAME) === 0x3c580
      if (falling) {
        if (nine) {
          if (steps < 0x20) return
          ram.setL(slot(9) + PC, 0xcf24)
          ram.setB(CAGE_STATE, 3)
          heights(world, 0xcea8, HEIGHTS_A6)
          heights(world, 0xceb8, HEIGHTS_AE)
          c.y = 0x409d
          c.pc = 0xd596
          return
        }
        if (steps >= 0x10) {
          if (y !== 0x409d) {
            c.y = 0x409d
            c.pc = 0xd596
          }
          return
        }
      }
      if (cy < 0x4026 || nine || y === 0x409d) return
      c.y = 0x40a8
      c.pc = 0xd562
      ram.setB(GATE_RAISED, 0)
    },
    // With the camera at $3452, kill flags 33 and 34 set
    0xd604: (_c, { ram }) => {
      if (ram.w(CAMERA_X) !== 0x3452) return
      ram.setB(KILLED_33, 1)
      ram.setB(KILLED_34, 1)
    },
    // Carried by slot 1 ($12 on, $17 above): from $3620 on, or $143 on from the camera, on at $D654
    0xd624: (c, { ram }) => {
      const x = ram.w(slot(1)) + 0x12
      c.x = x
      c.y = ram.w(slot(1) + Y) - 0x17
      if (signed(x) >= 0x3620 || onScreen(c, ram) >= 0x143) c.pc = 0xd654
    },
    // By chance (5 in 8) with slot 11 free, on at $D6CE
    0xd6b4: (c, world) => {
      const r = world.random()
      if (world.ram.w(slot(11)) !== 0) return
      if ((r & 7) <= 4) c.pc = 0xd6ce
    },
    // The gate's flag (Karamoon's item lies there for the taking) and kill flag 34 set
    0xd76a: (_c, { ram }) => {
      ram.setB(GATE_FLAG, 1)
      ram.setB(KILLED_34, 1)
    },
    // The guard on the steps: from $365A on, on at $D894; off the screen ($222 on) it comes again ($D8C8)
    0xd8b0: (c, { ram }) => {
      if (signed(c.x) >= 0x365a) c.pc = 0xd894
      if (onScreen(c, ram) >= 0x222) BarloomRoutines.stepsGuard(c, ram)
    },
    0xd8ba: (c, { ram }) => { if (onScreen(c, ram) >= 0x222) BarloomRoutines.stepsGuard(c, ram) },
    0xd8c8: (c, { ram }) => BarloomRoutines.stepsGuard(c, ram),
    // The slot its script's spawn at $D908 fills: the next one; or slot 3 ($16E), slot 2 on at $D654 when it shows
    // $41106
    0xd920: (_c, { ram }) => ram.setW(0xd90a, ram.w(0xd90a) + 0x7a),
    0xd92a: (_c, { ram }) => {
      ram.setW(0xd90a, 0x16e)
      if (ram.l(slot(2) + FRAME) === 0x41106) ram.setL(slot(2) + PC, 0xd654)
    },
    // The pieces (slots 3 to 10) set out from the table at $D982 about it
    0xd946: (c, { ram }) => BarloomRoutines.pieces(c, ram, 0xd982, 3, 8),
    // A piece flying (from slot 9 on the table at $DAA0), drifting one right each frame, until a $32 (on at $D91E)
    0xdb0a: (c, { ram }) => BarloomRoutines.fly(c, ram, slot(9), true, 0xd91e),
    // Before $44C is set, the camera's wall going right at $327E for y up to $3F42; after, at $3F5A on at $DBDE
    0xdb96: (c, { ram }) => {
      if (!ram.b(BARLOOM_44C)) {
        wall(ram, WALL_RIGHT, 0x327e, 0, 0x3f42)
        return
      }
      c.y = 0x3f5a
      c.pc = 0xdbde
    },
    // With the camera at $32E0 up to $3F48: slots 0 to 5, 7, 8, 10 and 11 on at $DC3E, and no sprite object
    0xdbf4: (_c, { ram }) => {
      if (ram.w(CAMERA_X) !== 0x32e0 || signed(ram.w(CAMERA_Y)) > 0x3f48) return
      for (const n of [0, 1, 2, 3, 4, 5, 7, 8, 10, 11]) ram.setL(slot(n) + PC, 0xdc3e)
      ram.setW(OBJECT_X, 0)
    }
  }

  /** A switch turned: its state (+$58) flipped, whether now on. */
  static turn (c: Creature, ram: Ram): boolean {
    const v = ~ram.w(c.at + 0x58) & 0xffff
    ram.setW(c.at + 0x58, v)
    return v !== 0
  }

  /** A switch's rest ($C10C): unstruck, on; its energy $78 again. */
  static rest (c: Creature, ram: Ram, to: number): void {
    if (!c.flash) c.pc = to
    restore(c, ram)
  }

  /** A switch still ($C6F2): unstruck, on; struck, its energy $78 again. */
  static still (c: Creature, ram: Ram, to: number): void {
    if (!c.flash) {
      c.pc = to
      return
    }
    restore(c, ram)
  }

  /** The beams' switch ($C492): struck, it turns; the first time either is struck, the beams go by their way. */
  static beams (c: Creature, ram: Ram, objectWay: (way: number) => boolean, off: number, on: number): void {
    if (!c.flash) return
    restore(c, ram)
    if (fullReach(ram)) return
    if (!BarloomRoutines.turn(c, ram)) {
      c.pc = off
      return
    }
    c.pc = on
    if (ram.b(BEAMS_STRUCK)) return
    ram.setB(BEAMS_STRUCK, 1)
    if (objectWay(ram.sb(BEAMS_WAY))) {
      if (ram.w(OBJECT_Y) === 0x3e00) ram.setL(OBJECT_SCRIPT, 0xe04a)
      return
    }
    if (ram.w(slot(11)) === 0x3590) ram.setL(slot(11) + PC, 0xc42c)
  }

  /** The cage's switch by its count ($C6AA): slot 5 on at $C8D4 or $C91E. */
  static cageSwitch (c: Creature, ram: Ram): void {
    const v = ram.sb(COUNT_C)
    if (v < 2) {
      c.pc = 0xc642
      ram.setL(slot(5) + PC, 0xc8d4)
    } else if (v === 2) {
      c.pc = 0xc656
      ram.setL(slot(5) + PC, 0xc91e)
    } else if (v < 4) {
      c.pc = 0xc664
      ram.setL(slot(5) + PC, 0xc8d4)
    } else {
      ram.setB(COUNT_C, 0)
      c.pc = 0xc672
      ram.setL(slot(5) + PC, 0xc91e)
    }
  }

  /** A way switch struck ($C74E): its count on (wrapping at 4), the way it sets (-1, 0, 1, 0). */
  static waySwitch (c: Creature, ram: Ram, count: number, way: number, to: number[]): void {
    if (!c.flash) return
    restore(c, ram)
    if (fullReach(ram)) return
    const v = (ram.b(count) + 1) & 0xff
    ram.setB(count, v)
    const sv = (v << 24) >> 24
    if (sv < 2) {
      c.pc = to[0]
      ram.setB(way, 0xff)
    } else if (sv === 2) {
      c.pc = to[1]
      ram.setB(way, 0)
    } else if (sv < 4) {
      c.pc = to[2]
      ram.setB(way, 1)
    } else {
      ram.setB(count, 0)
      c.pc = to[3]
      ram.setB(way, 0)
    }
  }

  /** Pieces set out ($C2C8): n slots from the first, each from 18 bytes of the table (its place about the creature,
   * its size, its frame from $414E4, its +$54, +$58 and +$5A). */
  static pieces (c: Creature, ram: Ram, table: number, first: number, n: number): void {
    for (let k = 0; k < n; k++) {
      const s = slot(first + k)
      const t = table + k * 18
      ram.setW(s + X, c.x + ram.w(t))
      ram.setW(s + Y, c.y + ram.w(t + 2))
      ram.setL(s + 4, ram.l(t + 4))
      ram.setL(s + FRAME, (0x414e4 + signed(ram.w(t + 8))) >>> 0)
      ram.setL(s + 0x54, ram.l(t + 10))
      ram.setW(s + 0x58, ram.w(t + 14))
      ram.setW(s + 0x5a, ram.w(t + 16))
    }
  }

  /** A piece flying ($C3A6): every 3 frames its frame on by the table (its size from the frame's header) and y by
   * it; x by +$5A every +$59 frames; y by the table at $DA12 until a $32. */
  static fly (c: Creature, ram: Ram, from: number, drift: boolean, end: number): void {
    const a = c.at
    const tick = (ram.b(a + 0x5b) - 1) & 0xff
    ram.setB(a + 0x5b, tick)
    if (tick === 0) {
      ram.setB(a + 0x5b, 3)
      const table = signedLong(a) < from ? 0xda6c : 0xdaa0
      let i = ram.w(a + 0x54)
      ram.setW(a + FRAME + 2, ram.w(a + FRAME + 2) + ram.w(table + signed(i)))
      ram.setL(a + 4, ram.l(c.frame))
      c.y = c.y + ram.w(table + signed(i) + 2)
      i = (i + 4) & 0xffff
      if (i === 0x34) i = 0
      ram.setW(a + 0x54, i)
    }
    if (drift) c.x = c.x + 1
    const t = (ram.b(a + 0x58) - 1) & 0xff
    ram.setB(a + 0x58, t)
    if (t === 0) {
      ram.setB(a + 0x58, ram.b(a + 0x59))
      c.x = c.x + ram.sb(a + 0x5a)
    }
    const j = ram.w(a + 0x56)
    const dy = ram.sb(0xda12 + signed(j))
    if (dy === 0x32) {
      c.pc = end
      return
    }
    c.y = c.y + dy
    ram.setW(a + 0x56, j + 1)
  }

  /** The bridge's guard again ($D2F4): from the camera at $332E, at $33D0, $40A0, 64 by $20, damage 2, not
   * hittable, energy 1, frame $40D00, on at $D116; short of it, on at $D91E. */
  static guardAgain (c: Creature, ram: Ram): void {
    if (signed(ram.w(CAMERA_X)) < 0x332e) {
      c.pc = 0xd91e
      return
    }
    ram.setL(c.at, 0x33d040a0)
    ram.setL(c.at + 4, 0x80020)
    ram.setL(c.at + 8, 0x2010100)
    c.pc = 0xd116
    c.frame = 0x40d00
  }

  /** The steps' guard again ($D8C8): with the camera at $3452 to $34BC, at $3512, $4074, 64 by $31, damage 2,
   * hittable, energy 2, frame $406DA, on at $D840; else on at $D91E. */
  static stepsGuard (c: Creature, ram: Ram): void {
    const cx = signed(ram.w(CAMERA_X))
    if (cx < 0x3452 || cx > 0x34bc) {
      c.pc = 0xd91e
      return
    }
    ram.setL(c.at, 0x35124074)
    ram.setL(c.at + 4, 0x80031)
    ram.setL(c.at + 8, 0x2000200)
    c.pc = 0xd840
    c.frame = 0x406da
  }

  /** The gate's lift ($D34A): up at $40A7 (slot 4 on at $D52E) or down at $40A8 ($D562). */
  static gate (ram: Ram, up: boolean): void {
    ram.setW(slot(4) + Y, up ? 0x40a7 : 0x40a8)
    ram.setL(slot(4) + PC, up ? 0xd52e : 0xd562)
    ram.setB(GATE_RAISED, up ? 1 : 0)
  }
}

/** A byte of the map. */
const tileAt = (world: CreatureWorld, address: number): number => (world as BarloomWorld).tile?.(address) ?? 0
