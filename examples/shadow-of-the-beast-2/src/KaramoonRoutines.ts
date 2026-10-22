import type { Creature } from './Creature.ts'
import type { CreatureWorld, Routine } from './Creatures.ts'
import type { Ram } from './Ram.ts'

/** The game's variables these routines use, in the original's memory. */
const CAMERA_X = 0x2be
const CAMERA_Y = 0x2c0
/** The hero: his jump's rising steps left, and the way he is carried (1 left, -1 right, 0 none) */
const JUMP_LEFT = 0x34e
const CARRIED = 0x34c
/** The camera's wall going right: its x (0 none) and the camera's y range it holds for */
const WALL_RIGHT = 0x3be
const WALL_RIGHT_Y = 0x3c0
/** How many creatures are alive */
const ALIVE = 0x413
/** A flag the place's code reads: the trapdoor in the ground has opened */
const TRAPDOOR_OPEN = 0x441
/** The sprite object's place, and the pointer to its sprite data */
const OBJECT_Y = 0xb1c
const OBJECT_X = 0xb1a
/** Kill flag 11, and the slots by address: slot n is at $466 + n x $7A */
const KILLED_11 = 0xb67
const SLOT_0 = 0x466
const SLOT_1 = 0x4e0
const SLOT_2 = 0x55a
const SLOT_5 = 0x6c8
const SLOT_10 = 0x92a
const SLOT_11 = 0x9a4
/** The map's byte the trapdoor opens (at $4D800, 32 to a column) */
const TRAPDOOR_TILE = 0x4f4b0

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16
/** The creature's x less the camera's, as the original's word arithmetic has it. */
const onScreen = (c: Creature, ram: Ram): number => signed(c.x - ram.w(CAMERA_X))
/** A random number 0 to n - 1 (n a power of two), from the original's random numbers. */
const pick = (world: CreatureWorld, n: number): number => world.random() & (n - 1)

/**
 * The first place's (Karamoon's) creature routines (file 21's code, notes/creatures.md), written again: each keyed by
 * its address in the original.
 */
export class KaramoonRoutines {
  static readonly ROUTINES: Record<number, Routine> = {
    // Turning back at the place's edges: by its way (+$5A), past an x it goes on at $BBEC; else beyond $17A on from
    // the camera it goes on at $BADC
    0xbaa6: (c, { ram }) => {
      const way = ram.sw(c.at + 0x5a)
      const edge = way > 0 ? 0x50a0 : way < 0 ? 0x5106 : 0x4f66
      if (signed(c.x) > edge) {
        c.pc = 0xbbec
        return
      }
      if (onScreen(c, ram) > 0x17a) c.pc = 0xbadc
    },
    // Turning at the place's edges by its way (+$5A): back at $BBEC; within $16A of the camera, on at $B9D0
    0xbbb2: (c, { ram }) => {
      const way = ram.sw(c.at + 0x5a)
      const x = signed(c.x)
      const back = way > 0 ? x <= 0x4f68 : way < 0 ? x <= 0x5050 : x <= 0x4e70
      if (back) {
        c.pc = 0xbbec
        return
      }
      if (onScreen(c, ram) <= 0x16a) c.pc = 0xb9d0
    },
    // A random number 0 to 7 into byte +$58 of the slot kept at $C20C, or at $C346
    0xc040: (_c, world) => world.ram.setB(SLOT_0 + world.ram.w(0xc20c) + 0x58, pick(world, 8)),
    0xc058: (_c, world) => world.ram.setB(SLOT_0 + world.ram.w(0xc346) + 0x58, pick(world, 8)),
    // A free slot from slot 5 on (five of them, or six high up past $4B64): its offset kept at $C346, slot 2's
    // script set to $C3A8, and on at $C33A
    0xc064: (c, { ram }) => {
      const high = signed(ram.w(CAMERA_Y)) > 0x3f80
      if (high && signed(c.x) < 0x4b64) return
      let left = high ? 5 : 4
      let slot = SLOT_5
      while (ram.w(slot) !== 0) {
        slot += 0x7a
        if (--left < 0) return
      }
      ram.setW(0xc346, ((high ? 10 : 9) - left) * 0x7a)
      c.pc = 0xc33a
      ram.setL(SLOT_2 + 0xc, 0xc3a8)
    },
    // Low down, or far enough from the camera, up to $4A8A: on at $BE76, slot 2's script set to $C0D8
    0xc0ae: (c, { ram }) => {
      const high = signed(ram.w(CAMERA_Y)) > 0x3f80
      if ((high || onScreen(c, ram) >= 0x15a) && signed(c.x) > 0x4a8a) return
      c.pc = 0xbe76
      ram.setL(SLOT_2 + 0xc, 0xc0d8)
    },
    // Low down with slot 10 free: on at $C270 (slot 2's script $C38A), or $C282 (slot 2's $C3C0)
    0xc238: (c, { ram }) => {
      if (signed(ram.w(CAMERA_Y)) > 0x3f80 || ram.w(SLOT_10) !== 0) return
      c.pc = 0xc270
      ram.setL(SLOT_2 + 0xc, 0xc38a)
    },
    0xc254: (c, { ram }) => {
      if (signed(ram.w(CAMERA_Y)) > 0x3f80 || ram.w(SLOT_10) !== 0) return
      c.pc = 0xc282
      ram.setL(SLOT_2 + 0xc, 0xc3c0)
    },
    // Gone far enough from the camera ($220 on), or near it ($BC), on at $C338
    0xc300: (c, { ram }) => { if (onScreen(c, ram) >= 0x220) c.pc = 0xc338 },
    0xc326: (c, { ram }) => { if (onScreen(c, ram) <= 0xbc) c.pc = 0xc338 },
    // Its count (+$58) down; below 0, on at $C4B4
    0xc4a8: (c, { ram }) => {
      const n = ram.sb(c.at + 0x58) - 1
      ram.setB(c.at + 0x58, n)
      if (n < 0) c.pc = 0xc4b4
    },
    // Counter B cleared; by chance, and by where it is, on at $C614
    0xc6c4: (c, world) => {
      const { ram } = world
      ram.setW(c.at + 0x5c, 0)
      const r = pick(world, 4)
      if (r >= 2) return
      const x = signed(c.x)
      const high = signed(ram.w(CAMERA_Y)) > 0x3f80
      const far = r === 0 || x < (high ? 0x4ab4 : 0x4a74)
      if (far ? x > 0x4c90 : true) c.pc = 0xc614
    },
    // Landing on one of the ledges of the table at $C3DE (y, x from, x to; six, or five high up) within 5 lines below
    // its feet: onto it, and on at $C4E4 (its x moved along by the drop, by which way it faces) or, for a narrow one,
    // $C488
    0xc70c: (c, { ram }) => {
      const x = signed(c.x)
      const feet = signed(c.y + c.h)
      const n = signed(ram.w(CAMERA_Y)) > 0x3f80 ? 5 : 6
      for (let k = 0, t = 0xc3de; k <= n; k++, t += 6) {
        const drop = signed(ram.w(t) - feet)
        if (drop < 0 || drop >= 5 || x < ram.sw(t + 2) || x > ram.sw(t + 4)) continue
        c.y = c.y + drop
        if (c.w !== 4) {
          c.pc = 0xc488
          return
        }
        c.x = c.frame === 0x2ca28 ? c.x + drop : c.x - drop
        c.pc = 0xc4e4
        return
      }
    },
    // A narrow one (4 bytes wide): on at $C780, or $C786
    0xc7ba: (c) => { if (c.w === 4) c.pc = 0xc780 },
    0xc7c8: (c) => { if (c.w === 4) c.pc = 0xc786 },
    // All but the first slot (slot 0) go on at $CDCA, or $CD50 (slot 0: $CD5A)
    0xcdce: (c) => { if (c.at !== SLOT_0) c.pc = 0xcdca },
    0xcddc: (c) => { c.pc = c.at !== SLOT_0 ? 0xcd50 : 0xcd5a },
    // All but slot 2 go on at $D0AA, or $D030 (slot 2: $D03A)
    0xd0ae: (c) => { if (c.at !== SLOT_2) c.pc = 0xd0aa },
    0xd0bc: (c) => { c.pc = c.at !== SLOT_2 ? 0xd030 : 0xd03a },
    // The thrower nearer: $124 to $17E on from the camera, with slot 11 free, it throws (on at $D8EC); beyond, back
    // to $D7D0
    0xd8cc: (c, { ram }) => {
      const d = onScreen(c, ram)
      if (d < 0x124) return
      if (d >= 0x17e) {
        c.pc = 0xd7d0
        return
      }
      if (ram.w(SLOT_11) === 0) c.pc = 0xd8ec
    },
    // With slot 11 in use (its missile thrown), back to $D91A
    0xd966: (c, { ram }) => { if (ram.w(SLOT_11) !== 0) c.pc = 0xd91a },
    // Walking right between the bounds the table at $D7B0 gives its kill number: past the right one, or the camera
    // past the left one with the creature far on the screen, on at $DBEE; at $15C to $17F from the camera, on at
    // $DBA6
    0xdb5e: (c, { ram }) => {
      const x = signed(c.x)
      const t = 0xd7b0 + (ram.w(c.at + 0x60) - 2) * 4
      if (x >= ram.sw(t)) {
        c.pc = 0xdbee
        return
      }
      if (signed(ram.w(t + 2) - 0x178) >= signed(ram.w(CAMERA_X))) return
      const d = onScreen(c, ram)
      if (d < 0x15c) return
      c.pc = d > 0x17f ? 0xdbee : 0xdba6
    },
    // Walking left between the same bounds: past the left one, or near the screen's edge, on at $DA74; at $17D to $1A3
    // from the camera, on at $DD20
    0xdcd8: (c, { ram }) => {
      const x = signed(c.x)
      const t = 0xd7b0 + (ram.w(c.at + 0x60) - 2) * 4
      if (x <= ram.sw(t + 2)) {
        c.pc = 0xda74
        return
      }
      if (signed(ram.w(t) - 0x188) <= signed(ram.w(CAMERA_X))) return
      const d = onScreen(c, ram)
      if (d > 0x1a3) return
      c.pc = d < 0x17d ? 0xda74 : 0xdd20
    },
    // The camera $38 or more below it: on at $E02A
    0xe188: (c, { ram }) => { if (signed(ram.w(CAMERA_Y) - c.y) >= 0x38) c.pc = 0xe02a },
    // Up to $4900: far on the screen ($1BA on) on at $DECE; near ($160 or less) with slot 5 free on at $E1DA; past
    // $4900 on at $E138
    0xe338: (c, { ram }) => {
      if (signed(c.x) >= 0x4900) {
        c.pc = 0xe138
        return
      }
      const d = onScreen(c, ram)
      if (d >= 0x1ba) c.pc = 0xdece
      else if (d <= 0x160 && ram.w(SLOT_5) === 0) c.pc = 0xe1da
    },
    // Coming in from one of four places, by where the camera is; beyond $4FAA it goes on at $BCC0
    0xbc2a: (c, world) => {
      const { ram } = world
      const cx = signed(ram.w(CAMERA_X))
      if (cx >= 0x4faa) {
        c.pc = 0xbcc0
        return
      }
      const n = pick(world, 4) * 4
      let table: number
      if (cx < 0x4e1a) {
        table = 0xb99c
        ram.setW(c.at + 0x5a, 0)
      } else if (cx <= 0x4ede) {
        table = 0xb9ac
        ram.setW(c.at + 0x5a, 1)
      } else {
        table = 0xb9bc
        ram.setW(c.at + 0x5a, 0xffff)
      }
      ram.setL(c.at, ram.l(table + n))
      c.pc = 0xb9d0
    },
    // The camera's wall going right, at $4A20 for the camera's y up to $3EE8
    0xbd88: (_c, { ram }) => {
      ram.setW(WALL_RIGHT, 0x4a20)
      ram.setW(WALL_RIGHT_Y, 0)
      ram.setW(WALL_RIGHT_Y + 2, 0x3ee8)
    },
    // With the camera at $4890 and below $40B0, on at $BD3C
    0xbd9a: (c, { ram }) => {
      if (ram.w(CAMERA_X) === 0x4890 && signed(ram.w(CAMERA_Y)) > 0x40b0) c.pc = 0xbd3c
    },
    // No wall going right
    0xbdb0: (_c, { ram }) => ram.setW(WALL_RIGHT, 0),
    // The trapdoor: with the camera in $4900 to $495E, $407B to $407F, the hero not rising high nor carried, the
    // trapdoor's tile is cleared, and on at $BDC0
    0xbdd2: (c, world) => {
      const { ram } = world
      const cx = signed(ram.w(CAMERA_X))
      const cy = signed(ram.w(CAMERA_Y))
      if (cx < 0x4900 || cx > 0x495e || cy < 0x407b || cy > 0x407f) return
      if (ram.sb(JUMP_LEFT) > 4 || ram.b(CARRIED) !== 0) return
      world.setMap(TRAPDOOR_TILE, 0)
      c.pc = 0xbdc0
      ram.setB(TRAPDOOR_OPEN, 1)
    },
    // Two creatures (slots 1 and 2) taking turns to flash; with the camera at $4890 and below $40B0, all but the
    // first slot cleared, one alive, and on at $BE74
    0xbe1c: (c, { ram }) => {
      if (ram.w(CAMERA_X) === 0x4890 && signed(ram.w(CAMERA_Y)) > 0x40b0) {
        for (let s = 0; s < 11; s++) ram.setW(SLOT_1 + s * 0x7a, 0)
        ram.setB(ALIVE, 1)
        c.pc = 0xbe74
        return
      }
      if (ram.b(SLOT_1 + 0xb) === 4) {
        ram.setB(SLOT_2 + 0xb, 4)
        ram.setB(SLOT_2 + 0xa, ram.b(SLOT_1 + 0xa))
      } else if (ram.b(SLOT_2 + 0xb) === 4) {
        ram.setB(SLOT_1 + 0xb, 4)
        ram.setB(SLOT_1 + 0xa, ram.b(SLOT_2 + 0xa))
      }
    },
    // A free slot from slot 5 on (four or five of them, by the camera's height): its offset kept at $C20C, slot 2's
    // script set to $C372, and on at $C200
    0xbfd2: (c, { ram }) => {
      const high = signed(ram.w(CAMERA_Y)) > 0x3f80
      let left = high ? 5 : 4
      let slot = SLOT_5
      while (ram.w(slot) !== 0) {
        slot += 0x7a
        if (--left < 0) return
      }
      ram.setW(0xc20c, ((high ? 10 : 9) - left) * 0x7a)
      c.pc = 0xc200
      ram.setL(SLOT_2 + 0xc, 0xc372)
    },
    // High up, or far enough on from the camera, past $4BE2: on at $BF24, slot 2's script set to $C16C
    0xc016: (c, { ram }) => {
      if (signed(ram.w(CAMERA_Y)) <= 0x3f80 && onScreen(c, ram) < 0x19a) return
      if (signed(c.x) < 0x4be2) return
      c.pc = 0xbf24
      ram.setL(SLOT_2 + 0xc, 0xc16c)
    },
    // Set up the creature at its place: its y, its death and touch scripts; the sprite object's y, and its sprite's
    // x from the object's
    0xc9f6: (c, { ram }) => {
      c.y = 0x3fbd
      ram.setL(c.at + 0x14, 0xc76e)
      ram.setL(c.at + 0x76, 0xc7a4)
      ram.setW(OBJECT_Y, 0x3fec)
      const sprite = ram.l(0xbfa)
      if (sprite < 0x10000) ram.setW(sprite + 0xe, ram.w(OBJECT_X))
    },
    // Slot 1's script to $C81A
    0xca1e: (_c, { ram }) => ram.setL(SLOT_1 + 0xc, 0xc81a),
    // Eight flyers (slots 0 to 2 and 5 to 9) given their paths (+$58) and speeds (+$5E) from the table at $CB5C;
    // kill flag 11 set
    0xcc0c: (_c, { ram }) => {
      let t = 0xcb5c
      for (const [first, n] of [[SLOT_0, 3], [SLOT_5, 5]]) {
        for (let k = 0; k < n; k++) {
          const s = first + k * 0x7a
          ram.setL(s + 0x58, ram.l(t))
          ram.setW(s + 0x5e, ram.w(t + 4))
          t += 6
        }
      }
      ram.setB(KILLED_11, 1)
    },
    // Flying along a path: x by its speed (+$5E), y by the next byte of the path (+$58): 30 goes back to the mark
    // (+$54), 20 marks the place and starts again from $CBDB, 50 ends it (on at $CC80)
    0xcc40: (c, { ram }) => {
      c.x = c.x + ram.sw(c.at + 0x5e)
      let p = ram.l(c.at + 0x58)
      for (let n = 0; n < 256; n++) {
        const d = ram.sb(p)
        p++
        if (d === 0x1e) {
          p = ram.l(c.at + 0x54)
        } else if (d === 0x14) {
          ram.setL(c.at + 0x54, p)
          p = 0xcbdb
        } else if (d === 0x32) {
          c.pc = 0xcc80
          return
        } else {
          c.y = c.y + d
          ram.setL(c.at + 0x58, p)
          return
        }
      }
    },
    // One of four places along x from the table at $CC96, and on at $CCC2
    0xcca8: (c, world) => {
      c.x = world.ram.w(0xcc96 + pick(world, 4) * 2)
      c.pc = 0xccc2
    },
    // One of four places along x from the table at $CC8E, and on at $CFA2
    0xcf88: (c, world) => {
      c.x = world.ram.w(0xcc8e + pick(world, 4) * 2)
      c.pc = 0xcfa2
    },
    // One of four places (x and y) from the table at $D1C0
    0xd1d0: (c, world) => world.ram.setL(c.at, world.ram.l(0xd1c0 + pick(world, 4) * 4)),
    // One of four places (x and y) from the table at $D302
    0xd312: (c, world) => world.ram.setL(c.at, world.ram.l(0xd302 + pick(world, 4) * 4)),
    // The encounter's tune (3)
    0xd498: (_c, world) => world.tune(3),
    // When slot 1 is free, on at $D4B4
    0xd4a6: (c, { ram }) => { if (ram.w(SLOT_1) === 0) c.pc = 0xd4b4 },
    // The place's tune (4) again
    0xd618: (_c, world) => world.tune(4),
    // With slot 11 in use (its missile thrown), back to $D81E
    0xd84a: (c, { ram }) => { if (ram.w(SLOT_11) !== 0) c.pc = 0xd81e },
    // The thrower: from $17E to $1DC on from the camera, with slot 11 free, it throws (on at $D7F0); nearer, it goes
    // on at $D946
    0xd8a4: (c, { ram }) => {
      const d = onScreen(c, ram)
      if (d > 0x1dc) return
      if (d < 0x17e) {
        c.pc = 0xd946
        return
      }
      if (ram.w(SLOT_11) === 0) c.pc = 0xd7f0
    },
    // Waiting for the camera at an x, then on
    0xd9c4: (c, { ram }) => { if (ram.w(CAMERA_X) === 0x43d4) c.pc = 0xda68 },
    0xd9e0: (c, { ram }) => { if (ram.w(CAMERA_X) === 0x43d4) c.pc = 0xd9f0 },
    0xda20: (c, { ram }) => { if (ram.w(CAMERA_X) === 0x444c) c.pc = 0xd9f0 },
    0xda3c: (c, { ram }) => { if (ram.w(CAMERA_X) === 0x4482) c.pc = 0xd9f0 },
    0xda58: (c, { ram }) => { if (ram.w(CAMERA_X) === 0x452e) c.pc = 0xd9f0 },
    // Its death, by which of two pictures it shows
    0xddfa: (c) => { c.pc = c.frame < 0x3e884 ? 0xde16 : 0xde20 },
    // Between $4698 and $4900: within $128 of the camera on at $E02C; beyond $182, with slot 5 free, on at $E28A;
    // outside them on at $DFDA
    0xe2fc: (c, { ram }) => {
      const x = signed(c.x)
      if (x >= 0x4900 || x <= 0x4698) {
        c.pc = 0xdfda
        return
      }
      const d = onScreen(c, ram)
      if (d <= 0x128) c.pc = 0xe02c
      else if (d >= 0x182 && ram.w(SLOT_5) === 0) c.pc = 0xe28a
    },
    // Its death, by which of two pictures it shows
    0xe36e: (c) => { c.pc = c.frame < 0x39b94 ? 0xe506 : 0xe390 }
  }
}
