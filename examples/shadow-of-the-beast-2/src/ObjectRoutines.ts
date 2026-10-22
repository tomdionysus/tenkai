import type { Ram } from './Ram.ts'
import type { SpriteObject } from './SpriteObject.ts'

/** What an object's routine may change outside the original's low memory: a byte of the map (a tile), by its address
 * in the original. */
export interface ObjectMap {
  setMap (address: number, tile: number): void
}

/** One of the 68000 routines the sprite object's scripts call, written again: it may move the script on by setting
 * the object's pc. */
export type ObjectRoutine = (o: SpriteObject, ram: Ram, map?: ObjectMap) => void

/** The camera's x in the original's memory */
const CAMERA_X = 0x2be
/** Where an item lies still, to be picked up ($44CE8: yield, again) */
const LYING = 0x44ce8
/** The camera's walls: going left (x, then its y range) and going right; the way the hero faces (1 right, 0 left) */
const WALL_LEFT = 0x3b8
const WALL_RIGHT = 0x3be
const FACING = 0x2d9
/** The hero: his jump ($349), falling ($34F), his fall's steps ($350, $352); set, a jump of his ends in a fall */
const JUMPING = 0x349
const FALLING = 0x34f
const FALL_STEPS = 0x350
const FALL_352 = 0x352
const JUMP_FALLS = 0x3b0
/** The panel's slide: the routine it is running ($5A18) */
const SLIDE_RUNNING = 0x3a6
/** The goblins' caves: the chief woken, the bridge down, $43F, and $3B4 (set by the place) */
const CHIEF_WOKEN = 0x43c
const BRIDGE_DOWN = 0x43d
const CAVES_43F = 0x43f
const CAVES_3B4 = 0x3b4
/** Barloom: the lift's rise, the cage's place (x, y) and what hangs from it, the cage's ways ($447 x, $448 y), the
 * hanging thing caught, the floor broken; the hero held by the lift; the joystick's up and down (1 up, -1 down) */
const LIFT_RISE = 0x432
const CAGE = 0x434
const HANGING = 0x438
const WAY_A = 0x447
const WAY_B = 0x448
const CAUGHT = 0x449
const FLOOR_BROKEN = 0x451
const LIFT_FLAGS = [0x3b0, 0x3b2, 0x3b3, 0x3b1, 0x3b4, 0x3b6]
const ON_LIFT = 0x3b6
const JOY_Y = 0xbb3
const CAMERA_Y = 0x2c0
/** The sprite object's hittable byte (+7: -1 not) */
const OBJECT_HITTABLE = 0xb21
/** The random numbers' state ($26A) */
const SEED = 0xbe2
/** A creature slot's address: slot n is at $466 + n x $7A */
const slot = (n: number): number => 0x466 + n * 0x7a
/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16
/** The original's random numbers ($26A): the state shifted left, its new bit 0 bit 23 exclusive-or bit 1. */
const random = (ram: Ram): number => {
  let v = (ram.l(SEED) << 1) >>> 0
  if (((v >>> 23) & 1) ^ ((v >>> 1) & 1)) v = (v + 1) >>> 0
  ram.setL(SEED, v)
  return v
}
/** One of the camera's walls, for every y. */
const wall = (ram: Ram, at: number, x: number): void => {
  ram.setW(at, x)
  ram.setW(at + 2, 0)
  ram.setW(at + 4, 0x7fff)
}
/** Barloom's: where the falling item comes to lie, the game's table's entry for it, the object's damage byte */
const BARLOOM_FLOOR = 0x412c
const BARLOOM_ITEM_ENTRY = 0x44700
const OBJECT_DAMAGE = 0xb20
/** The pit's beast (slot 1): its place, and the frame it shows with its mouth up */
const PIT_BEAST = 0x4e0
const PIT_MOUTH_UP = 0x30ab0
/** Something at the pit's beast's mouth: $7C left of it, so far below (2 more with its mouth down). */
const PIT_MOUTH = (o: SpriteObject, ram: Ram, below: number): void => {
  o.x = ram.w(PIT_BEAST) - 0x7c
  o.y = ram.w(PIT_BEAST + 2) + (ram.l(PIT_BEAST + 0x10) === PIT_MOUTH_UP ? 0 : 2) + below
}
/** The crags: the gate's object has come down, kill flag 27, slot 0's kill number */
const CRAGS_OBJECT_DOWN = 0x443
const KILLED_27 = 0xb77
const SLOT_0 = 0x466
const SLOT_0_KILL = 0x4c6
/** The crags: the map's bytes of the ladder by the gate (at $4D800, 32 to a column), eight of them */
const CRAGS_LADDER = 0x4e2d0

/**
 * The sprite object's routines (notes/objects.md), written again: the game's own (file 62's, for the items: each lies
 * out of reach until a flag is set) and each place's, keyed by their addresses in the original.
 */
export class ObjectRoutines {
  static readonly GAME: Record<number, ObjectRoutine> = {
    // Lying to be picked up once kill flag 11 ($B67), or the flag at $43F, or the one at $442, is set
    0x44cf4: (o, ram) => { if (ram.b(0xb67)) o.pc = LYING },
    0x44d06: (o, ram) => { if (ram.b(0x43f)) o.pc = LYING },
    0x44d18: (o, ram) => { if (ram.b(0x442)) o.pc = LYING },
    // Or the flag at $456 (a gift given)
    0x44d2a: (o, ram) => { if (ram.b(0x456)) o.pc = LYING }
  }

  /** The crags' (and the hall's) */
  static readonly CRAGS: Record<number, ObjectRoutine> = {
    // Before the gate's object has come down, with kill flag 27 set and slot 0 free or not the creature of kill number
    // 3, the ladder by the gate goes (its map bytes cleared), on at $D404
    0xd34e: (o, ram, map) => {
      if (ram.b(CRAGS_OBJECT_DOWN) || !ram.b(KILLED_27)) return
      if (ram.w(SLOT_0) !== 0 && ram.w(SLOT_0_KILL) === 3) return
      for (let i = 0; i < 8; i++) map?.setMap(CRAGS_LADDER + i, 0)
      o.pc = 0xd404
    }
  }

  /** Barloom's */
  static readonly BARLOOM: Record<number, ObjectRoutine> = {
    // With the floor broken, at $40DC
    0xdf48: (o, ram) => { if (ram.b(FLOOR_BROKEN)) o.y = 0x40dc },
    // The lift's rise begun ($C2) when it is at rest
    0xdf78: (_o, ram) => { if (ram.w(LIFT_RISE) === 0) ram.setW(LIFT_RISE, 0xc2) },
    // The lift: at $3ED6 and its rise
    0xdf86: (o, ram) => { o.y = 0x3ed6 + ram.w(LIFT_RISE) },
    // With slot 7 in use and of kill number 3, at its x, showing its +$54 frame, its +$58 high
    0xdf9e: (o, ram) => {
      const s = slot(7)
      if (ram.w(s) === 0 || ram.w(s + 0x60) !== 3) return
      o.x = ram.w(s)
      o.frame = ram.l(s + 0x54)
      o.height = ram.w(s + 0x58)
    },
    // The cage moved by its ways: along between $3122 and $31A4, up and down between $405C and $40AA (down no
    // further, with the hanging thing caught, than its $4086); what hangs from it moving with it when caught
    0xdfc8: (_o, ram) => {
      const caught = ram.b(CAUGHT) !== 0
      const step = (at: number, d: number): void => {
        ram.setW(CAGE + at, ram.w(CAGE + at) + d)
        if (caught) ram.setW(HANGING + at, ram.w(HANGING + at) + d)
      }
      const wa = ram.sb(WAY_A)
      if (wa < 0) {
        if (ram.w(CAGE) !== 0x3122) step(0, -1)
      } else if (wa > 0) {
        if (ram.w(CAGE) !== 0x31a4) step(0, 1)
      }
      const wb = ram.sb(WAY_B)
      if (wb < 0) {
        if (ram.w(CAGE + 2) !== 0x405c) step(2, -1)
      } else if (wb > 0) {
        if (ram.w(CAGE + 2) === 0x40aa || (caught && ram.w(HANGING + 2) === 0x4086)) return
        step(2, 1)
      }
    },
    // The lift by the tower: with the camera at $3FB0, facing left the camera's wall going left at $3F8C (y up to
    // $5000), facing right the hero off it; at $3F8C to $3F96 and $41A0 with down held, it takes him (on at $E0F0)
    0xe086: (o, ram) => {
      const cx = signed(ram.w(CAMERA_X))
      if (cx === 0x3fb0) {
        if (!ram.b(FACING)) {
          ram.setW(WALL_LEFT, 0x3f8c)
          ram.setW(WALL_LEFT + 2, 0)
          ram.setW(WALL_LEFT + 4, 0x5000)
          return
        }
        ram.setB(ON_LIFT, 0)
      }
      if (cx > 0x3f96 || cx < 0x3f8c || ram.w(CAMERA_Y) !== 0x41a0 || ram.sb(JOY_Y) >= 0) return
      for (const a of LIFT_FLAGS) ram.setB(a, 1)
      ram.setB(JUMPING, 0)
      ram.setB(FALLING, 0)
      o.pc = 0xe0f0
    },
    // The item a creature lets fall comes down to $412C: there it lies (on at $44CE8), able to touch, and the game's
    // table's entry for it ($44700, which $C0E holds) has it at its x
    0xd81c: (o, ram) => {
      if (signed(o.y) < BARLOOM_FLOOR) return
      o.y = BARLOOM_FLOOR
      ram.setW(BARLOOM_ITEM_ENTRY + 0xe, o.x)
      ram.setB(OBJECT_DAMAGE, 1)
      o.pc = LYING
    }
  }

  /** The plains' (their east's and the pit's): the things the creatures throw, and the pit's beast's fire */
  static readonly PLAINS: Record<number, ObjectRoutine> = {
    // Within $63 of the camera's x it goes (on at $C300)
    0xc2ee: (o, ram) => { if (signed(o.x - ram.w(CAMERA_X)) <= 0x63) o.pc = 0xc300 },
    // The beast's fire at its mouth (slot 1), lower when it is not showing frame $30AB0: $56 below, or 3 above
    0xb55c: (o, ram) => PIT_MOUTH(o, ram, 0x56),
    0xb820: (o, ram) => PIT_MOUTH(o, ram, -3),
    // The fire going on down and left
    0xb842: (o) => {
      o.x = o.x - 4
      o.y = o.y + 3
    }
  }

  /** The goblins' caves' */
  static readonly GOBLINS: Record<number, ObjectRoutine> = {
    // The bridge's object: with the bridge down, at $41D8, $28 high, frame $37600, not hittable; else the camera's
    // wall going left at $4340, and with the chief woken on at $DFF8
    0xdfbe: (o, ram) => {
      if (ram.b(BRIDGE_DOWN)) {
        o.y = 0x41d8
        o.height = 0x28
        o.frame = 0x37600
        ram.setB(OBJECT_HITTABLE, 0xff)
        return
      }
      wall(ram, WALL_LEFT, 0x4340)
      if (ram.b(CHIEF_WOKEN)) o.pc = 0xdff8
    },
    // A falling stone at one of four places along (the table at $E196 from the camera at $40AC, else $E19E; the
    // first with $43F set)
    0xe1b4: (o, ram) => {
      const t = signed(ram.w(CAMERA_X)) >= 0x40ac ? 0xe196 : 0xe19e
      const r = ram.b(CAVES_43F) ? 0 : (random(ram) & 3) * 2
      o.x = ram.w(t + r)
    },
    // The stone falls: unless the panel's slide is running $E2A6, at $10A to $116 on from the camera, or onto slot 2
    // or slot 3 (alive, $6A to $7C on from it: crushed, its death), on at $E256
    0xe1e2: (o, ram) => {
      if (ram.l(SLIDE_RUNNING) === 0xe2a6) return
      const d = signed(o.x - ram.w(CAMERA_X))
      if (d <= 0x116 && d >= 0x10a) {
        o.pc = 0xe256
        return
      }
      for (const s of [slot(2), slot(3)]) {
        if (ram.sb(s + 0xa) <= 0) continue
        const e = signed(ram.w(s) - o.x)
        if (e < 0x6a || e > 0x7c) {
          if (s === slot(2)) continue
          return
        }
        ram.setB(s + 0xa, 0)
        ram.setL(s + 0xc, ram.l(s + 0x14))
        ram.setB(s + 0x68, 0)
        o.pc = 0xe256
        return
      }
    },
    // With slot 5's counter A at $17, on at $E2C0
    0xe2b2: (o, ram) => { if (ram.w(slot(5) + 0x5e) === 0x17) o.pc = 0xe2c0 },
    // With the camera at $4146: walls both ways there ($413E left, $4146 right), the hero's jumps end in falls (one
    // now becomes one), on at $E376
    0xe328: (o, ram) => {
      if (ram.w(CAMERA_X) !== 0x4146) return
      wall(ram, WALL_LEFT, 0x413e)
      wall(ram, WALL_RIGHT, 0x4146)
      ram.setB(JUMP_FALLS, 1)
      if (ram.b(JUMPING)) {
        ram.setB(JUMPING, 0)
        ram.setB(FALLING, 1)
        ram.setW(FALL_STEPS, 0)
        ram.setW(FALL_352, 0)
      }
      o.pc = 0xe376
    },
    // With the camera at $3F10, the camera's wall going right at $3F1C; at $3EE0 no walls, on at $E4C6
    0xe416: (o, ram) => {
      const cx = ram.w(CAMERA_X)
      if (cx === 0x3f10) {
        wall(ram, WALL_RIGHT, 0x3f1c)
      } else if (cx === 0x3ee0) {
        ram.setW(WALL_LEFT, 0)
        ram.setW(WALL_RIGHT, 0)
        o.pc = 0xe4c6
      }
    },
    // With the camera at $4062: with $3B4 set on at $E52A, else the camera's wall going left at $4032; at $3F8C,
    // facing right the wall going right at $401C, facing left none
    0xe4d2: (o, ram) => {
      const cx = ram.w(CAMERA_X)
      if (cx === 0x4062) {
        if (ram.b(CAVES_3B4)) o.pc = 0xe52a
        else wall(ram, WALL_LEFT, 0x4032)
      } else if (cx === 0x3f8c) {
        if (ram.b(FACING)) wall(ram, WALL_RIGHT, 0x401c)
        else ram.setW(WALL_RIGHT, 0)
      }
    },
    // With the camera at $3E44: facing left the camera's wall going left at $3DC2, facing right none
    0xe594: (_o, ram) => {
      if (ram.w(CAMERA_X) !== 0x3e44) return
      if (ram.b(FACING)) ram.setW(WALL_LEFT, 0)
      else wall(ram, WALL_LEFT, 0x3dc2)
    },
    // The camera's wall going right at $3E44
    0xe5f0: (_o, ram) => wall(ram, WALL_RIGHT, 0x3e44)
  }

  static readonly BY_PLACE: Record<string, Record<number, ObjectRoutine>> = {
    karamoon: {
      // With the camera at $4C6A, on at $E724
      0xe716: (o, ram) => { if (ram.w(CAMERA_X) === 0x4c6a) o.pc = 0xe724 }
    },
    crags: ObjectRoutines.CRAGS,
    hall: ObjectRoutines.CRAGS,
    goblins: ObjectRoutines.GOBLINS,
    barloom: ObjectRoutines.BARLOOM,
    plains: ObjectRoutines.PLAINS,
    'plains-east': ObjectRoutines.PLAINS,
    pit: ObjectRoutines.PLAINS
  }

  /** The routines a place's objects may call: the game's and the place's own. */
  static of (place: string): Map<number, ObjectRoutine> {
    return new Map(Object.entries({ ...ObjectRoutines.GAME, ...(ObjectRoutines.BY_PLACE[place] ?? {}) }).map(([a, r]) => [Number(a), r]))
  }
}
