import type { Creature } from './Creature.ts'
import type { CreatureWorld, Routine } from './Creatures.ts'
import type { Ram } from './Ram.ts'

/** The game's variables these routines use, in the original's memory. */
const CAMERA_X = 0x2be
const CAMERA_Y = 0x2c0
/** The way the hero faces (1 right, 0 left) */
const FACING = 0x2d9
/** The panel's slide ($5A18): the routine it runs at its end, the one running, its step time and its count (-1 to
 * start one) */
const SLIDE_END = 0x3a2
const SLIDE_RUNNING = 0x3a6
const SLIDE_TIME = 0x3aa
const SLIDE_COUNT = 0x3ab
/** Set: a jump of the hero's ends in a fall ($34D6) */
const JUMP_FALLS = 0x3b0
/** The camera's walls: going left (x, then its y range) and going right */
const WALL_LEFT = 0x3b8
const WALL_RIGHT = 0x3be
/** How many creatures are alive */
const ALIVE = 0x413
/** The caves' flags: the hall's goblin chief has been woken ($43C), the bridge is down ($43D), $43E and $43F set by
 * the place's scripts and objects */
const CHIEF_WOKEN = 0x43c
const BRIDGE_DOWN = 0x43d
const CAVES_43E = 0x43e
const CAVES_43F = 0x43f
/** The sprite object: its y, its script's place, its frame, its item */
const OBJECT_Y = 0xb1c
const OBJECT_SCRIPT = 0xb22
const OBJECT_FRAME = 0xb26
const OBJECT_ITEM = 0xb3a
/** Kill flag 15 */
const KILLED_15 = 0xb6b
/** The key last pressed (the keyboard's code): $BF and $CF start the hero asking */
const KEY = 0xbb7
/** The tune playing (the music player is asked for it at $FBD4) */
const TUNE = 0xbc0
/** A byte of the music player's, cleared as a creature is struck */
const MUSIC_FE96 = 0xfe96
/** The map's byte the caves' door is (at $4D800, 32 to a column) */
const DOOR_TILE = 0x4ea52
/** The ground's heights of the bridge's tiles ($9B to $9D: 16 bytes each, from $5125C), 48 of them */
const BRIDGE_HEIGHTS = 0x5130c

/** A slot's address: slot n is at $466 + n x $7A; and its fields */
const slot = (n: number): number => 0x466 + n * 0x7a
const X = 0
const Y = 2
const DAMAGE = 8
const ENERGY = 0xa
const FLASH = 0xb
const PC = 0xc
const DEATH = 0x14
const GROUND = 0x68

/** What the caves' routines need beyond the creatures' world: the ground's heights and the map's tiles, by their
 * addresses in the original (not yet given by the remake's world: without them nothing changes and the map reads 0) */
interface CavesWorld extends CreatureWorld {
  setHeight?: (address: number, height: number) => void
  tile?: (address: number) => number
}

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16
/** A long as a signed number. */
const signedLong = (v: number): number => v | 0
/** The creature's x less the camera's, as the original's word arithmetic has it. */
const onScreen = (c: Creature, ram: Ram): number => signed(c.x - ram.w(CAMERA_X))
/** A random number from the original's random numbers, masked. */
const masked = (world: CreatureWorld, mask: number): number => world.random() & mask
/** Ask for a tune, as the place's code does (into $BC0 and the music player). */
const tune = (world: CreatureWorld, n: number): void => {
  world.ram.setB(TUNE, n)
  world.tune(n)
}
/** One of the camera's walls, for every y. */
const wall = (ram: Ram, at: number, x: number): void => {
  ram.setW(at, x)
  ram.setW(at + 2, 0)
  ram.setW(at + 4, 0x7fff)
}
/** A byte of the map. */
const tileAt = (world: CreatureWorld, address: number): number => (world as CavesWorld).tile?.(address) ?? 0

/**
 * The goblins' caves' creature routines (notes/creatures.md), written again: each keyed by its address in the
 * original.
 */
export class GoblinsRoutines {
  static readonly ROUTINES: Record<number, Routine> = {
    // At $152 on from the camera, on at $B99A
    0xb986: (c, { ram }) => { if (onScreen(c, ram) === 0x152) c.pc = 0xb99a },
    // A bat comes out at one of eight places, with its script, from the table at $BA7E (x and y, then the script);
    // 16 by $15, frame $404EA, damage 2, hittable, energy 1
    0xbb22: (c, world) => {
      const { ram } = world
      const t = 0xba7e + masked(world, 7) * 8
      ram.setL(c.at, ram.l(t))
      c.pc = ram.l(t + 4)
      c.frame = 0x404ea
      ram.setL(c.at + 4, 0x20015)
      c.damage = 2
      c.mode = 0
      c.energy = 1
      c.flag = 0
    },
    // The chief asleep: struck, or the camera at $4518, or the hero beginning to ask, wakes him: on at $BC72, slot
    // 5 on at $C07A, kill flag 15 set, tune 2
    0xbc2e: (c, world) => {
      const { ram } = world
      const key = ram.b(KEY)
      if (!c.flash && ram.w(CAMERA_X) !== 0x4518 && key !== 0xbf && key !== 0xcf) return
      ram.setB(CHIEF_WOKEN, 1)
      c.pc = 0xbc72
      ram.setL(slot(5) + PC, 0xc07a)
      ram.setB(KILLED_15, 1)
      tune(world, 2)
    },
    // Short of the camera at $439C, with slot 7 free, on at $BD94
    0xbd7e: (c, { ram }) => {
      if (signed(ram.w(CAMERA_X)) < 0x439c && ram.w(slot(7)) === 0) c.pc = 0xbd94
    },
    // The chief's guards on: slot 2 (with energy) at $BFB8, slot 3 at $C096, slot 4 at $C1A0; the sprite object on
    // at $DFF8
    0xbe08: (_c, { ram }) => {
      if (ram.sb(slot(2) + ENERGY) > 0) ram.setL(slot(2) + PC, 0xbfb8)
      if (ram.sb(slot(3) + ENERGY) > 0) ram.setL(slot(3) + PC, 0xc096)
      if (ram.sb(slot(4) + ENERGY) > 0) ram.setL(slot(4) + PC, 0xc1a0)
      ram.setL(OBJECT_SCRIPT, 0xdff8)
    },
    // Its death: off the ground, by the frame it shows on at $BE88 (from $3BAEA) or $BE92
    0xbe6e: (c) => {
      c.ground = false
      c.pc = signedLong(c.frame) >= 0x3baea ? 0xbe88 : 0xbe92
    },
    // The bridge: with the camera at $4546 and the chief woken, slot 1 at $4480 and the bridge's tiles solid ($20);
    // with the camera anywhere else, the bridge's tiles open (0)
    0xbf50: (_c, world) => {
      const { ram } = world
      let h = 0
      if (ram.w(CAMERA_X) === 0x4546) {
        if (!ram.b(CHIEF_WOKEN)) return
        ram.setW(slot(1) + X, 0x4480)
        h = 0x20
      }
      for (let i = 0; i < 48; i++) (world as CavesWorld).setHeight?.(BRIDGE_HEIGHTS + i, h)
    },
    // Before the bridge is down: above $4182 with the camera at $43B4 facing left, the camera's wall going left at
    // $4340; else (below, or facing right) none
    0xbf7a: (_c, { ram }) => {
      if (ram.b(BRIDGE_DOWN)) return
      if (signed(ram.w(CAMERA_Y)) < 0x4182) {
        if (ram.w(CAMERA_X) !== 0x43b4) return
        if (!ram.b(FACING)) {
          wall(ram, WALL_LEFT, 0x4340)
          return
        }
      }
      ram.setW(WALL_LEFT, 0)
    },
    // The bridge to be laid from its far end ($5133B, +$54), counter B (+$5C) cleared
    0xc010: (c, { ram }) => {
      ram.setL(c.at + 0x54, 0x5133b)
      ram.setW(c.at + 0x5c, 0)
    },
    // Laying the bridge: while not at its start, slot 1 on at $BF38, and every other frame one more height solid
    0xc01e: (c, world) => {
      const { ram } = world
      const at = ram.l(c.at + 0x54)
      if (signedLong(at) < BRIDGE_HEIGHTS) return
      ram.setL(slot(1) + PC, 0xbf38)
      const t = ~ram.b(c.at + 0x5c) & 0xff
      ram.setB(c.at + 0x5c, t)
      if (t === 0) return
      ;(world as CavesWorld).setHeight?.(at, 0x20)
      ram.setL(c.at + 0x54, at - 1)
    },
    // With fewer than two alive, back to $C04C
    0xc050: (c, { ram }) => { if (ram.b(ALIVE) < 2) c.pc = 0xc04c },
    // With the camera anywhere but $4546, on at $C096 (or $C1A0)
    0xc086: (c, { ram }) => { if (ram.w(CAMERA_X) !== 0x4546) c.pc = 0xc096 },
    0xc190: (c, { ram }) => { if (ram.w(CAMERA_X) !== 0x4546) c.pc = 0xc1a0 },
    // With the camera up to $43D0 and slot 5 (or 6) free, on at $C100 (or $C1D2)
    0xc0ea: (c, { ram }) => {
      if (signed(ram.w(CAMERA_X)) <= 0x43d0 && ram.w(slot(5)) === 0) c.pc = 0xc100
    },
    0xc1bc: (c, { ram }) => {
      if (signed(ram.w(CAMERA_X)) <= 0x43d0 && ram.w(slot(6)) === 0) c.pc = 0xc1d2
    },
    // The lever struck: on at $C2A8, its energy $64 again, and the panel slides ($46 a step) to run $E2A6 at its end
    0xc278: (c, { ram }) => {
      if (!c.flash) return
      c.pc = 0xc2a8
      ram.setB(MUSIC_FE96, 0)
      ram.setW(c.at + ENERGY, 0x6400)
      ram.setB(SLIDE_TIME, 0x46)
      ram.setB(SLIDE_COUNT, 0xff)
      ram.setL(SLIDE_END, 0xe2a6)
    },
    // With the camera at $415E up to $40CD: facing left, the camera's wall going left at $3F32; facing right, none
    0xc308: (_c, { ram }) => {
      if (ram.w(CAMERA_X) !== 0x415e || signed(ram.w(CAMERA_Y)) > 0x40cd) return
      if (ram.b(FACING)) ram.setW(WALL_LEFT, 0)
      else wall(ram, WALL_LEFT, 0x3f32)
    },
    // The second lever struck: on at $C35E, its energy $64 again
    0xc342: (c, { ram }) => {
      if (!c.flash) return
      c.pc = 0xc35e
      ram.setB(MUSIC_FE96, 0)
      ram.setW(c.at + ENERGY, 0x6400)
    },
    // With the door open (its map byte set), or the sprite object's script past $E2E6, on at $C386
    0xc3ae: (c, world) => {
      if (tileAt(world, DOOR_TILE) !== 0 || signedLong(world.ram.l(OBJECT_SCRIPT)) > 0xe2e6) c.pc = 0xc386
    },
    // Struck: on at $C3E2
    0xc3d4: (c) => { if (c.flash) c.pc = 0xc3e2 },
    // Slot 5 flashes
    0xc49c: (_c, { ram }) => ram.setB(slot(5) + FLASH, 4),
    // With the camera below $41C1, on at $C554, tune 2 (unless playing)
    0xc530: (c, world) => {
      if (signed(world.ram.w(CAMERA_Y)) <= 0x41c1) return
      c.pc = 0xc554
      if (world.ram.b(TUNE) !== 2) tune(world, 2)
    },
    // Climbing: 5 up (7 with frame $3B192); from frame $3BAEA on, on at $C5CE (with frame $3F8BA, slot 4 on at
    // $C07A and 10 up; else 5 up, 7 with frame $3EF78)
    0xc57c: (c, { ram }) => {
      const f = c.frame
      if (signedLong(f) < 0x3baea) {
        if (f === 0x3b192) c.y = c.y - 2
        c.y = c.y - 5
        return
      }
      c.pc = 0xc5ce
      if (f === 0x3f8ba) {
        ram.setL(slot(4) + PC, 0xc07a)
        c.y = c.y - 10
        return
      }
      if (f === 0x3ef78) c.y = c.y - 2
      c.y = c.y - 5
    },
    // Unless slot 3 is at $C52A, on at $C682
    0xc670: (c, { ram }) => { if (ram.l(slot(3) + PC) !== 0xc52a) c.pc = 0xc682 },
    // A goblin walking right: with a jump ending in a fall (and $43F clear), harmless, on at $C80E; else by chance
    // (1 in 32) slot 0, with slot 4 free and 6 bytes wide, jumps (16 on, on at $C758); beyond $17F on from the
    // camera on at $C80E; from $15C, it strikes (16 on when 6 wide, on at $C7DA)
    0xc6ee: (c, world) => {
      const { ram } = world
      if (!ram.b(CAVES_43F) && ram.b(JUMP_FALLS)) {
        c.damage = 0
        c.pc = 0xc80e
        return
      }
      if (masked(world, 0x1f) === 0 && c.at === slot(0) && ram.w(slot(4)) === 0 && c.w === 6) {
        c.x = c.x + 0x10
        c.pc = 0xc758
        return
      }
      const d = onScreen(c, ram)
      if (d > 0x17f) {
        c.pc = 0xc80e
        return
      }
      if (d < 0x15c) return
      if (c.w === 6) c.x = c.x + 0x10
      c.pc = 0xc7da
    },
    // From $4436 on, on at $C986
    0xc7cc: (c) => { if (signed(c.x) >= 0x4436) c.pc = 0xc986 },
    // A goblin walking left: with a jump ending in a fall (and $43F clear), harmless, and up to $4226 on at $CA46
    // (slot 0), $CA54 (slot 1) or $C9E6; else by chance (1 in 32) slot 0 with slot 4 free jumps (on at $C904);
    // nearer than $17D from the camera on at $C9BC; $17D to $1A2 it strikes (on at $C988)
    0xc886: (c, world) => {
      const { ram } = world
      if (!ram.b(CAVES_43F) && ram.b(JUMP_FALLS)) {
        c.damage = 0
        if (signed(c.x) > 0x4226) return
        c.pc = c.at === slot(0) ? 0xca46 : c.at === slot(1) ? 0xca54 : 0xc9e6
        return
      }
      if (masked(world, 0x1f) === 0 && c.at === slot(0) && ram.w(slot(4)) === 0) {
        c.pc = 0xc904
        return
      }
      const d = onScreen(c, ram)
      if (d < 0x17d) c.pc = 0xc9bc
      else if (d < 0x1a3) c.pc = 0xc988
    },
    // Up to $4296, on at $C986
    0xc978: (c) => { if (signed(c.x) <= 0x4296) c.pc = 0xc986 },
    // By chance (3 in 4) on at $CA00
    0xc9e8: (c, world) => { if (masked(world, 3) !== 0) c.pc = 0xca00 },
    // A goblin anew at $4240, $4231: 32 by $2F, damage 2, hittable, energy 6, frame $378D8, its counters cleared,
    // on at $C684
    0xca18: (c, { ram }) => {
      c.x = 0x4240
      c.y = 0x4231
      ram.setL(c.at + 4, 0x4002f)
      ram.setL(c.at + DAMAGE, 0x2000600)
      c.pc = 0xc684
      c.frame = 0x378d8
      ram.setL(c.at + 0x5c, 0)
    },
    // Slots 0 and 1 both up to $4226 and the two alive: this one at $4226 (on at $CAA6) and slot 1 at $4222 (on at
    // $CAB8), both frame $378D8 and their counters cleared
    0xca5a: (c, { ram }) => {
      if (ram.sw(slot(0)) > 0x4226 || ram.sw(slot(1)) > 0x4226 || ram.b(ALIVE) !== 2) return
      c.x = 0x4226
      c.frame = 0x378d8
      c.pc = 0xcaa6
      ram.setL(c.at + 0x5c, 0)
      const s = slot(1)
      ram.setW(s + X, 0x4222)
      ram.setL(s + 0x10, 0x378d8)
      ram.setL(s + PC, 0xcab8)
      ram.setL(s + 0x5c, 0)
    },
    // Between $3FDC and $3FFE with the sprite object at $422A: the object on at $E602, tune 3. Else in reach of the
    // pool's edge ($403C to $4100, or 4 bytes wider $402C to $4100 and 16 on), on at $D27A, its talk $B1C6 and
    // special $B280
    0xcc08: (c, world) => {
      const { ram } = world
      const x = signed(c.x)
      if (x >= 0x3fdc && x <= 0x3ffe && ram.w(OBJECT_Y) === 0x422a) {
        ram.setL(OBJECT_SCRIPT, 0xe602)
        tune(world, 3)
        return
      }
      if (c.w === 4) {
        if (x < 0x403c || x > 0x4100) return
      } else {
        if (x < 0x402c || x > 0x4100) return
        c.x = c.x + 0x10
      }
      c.pc = 0xd27a
      ram.setL(c.at + 0x22, 0xb1c6)
      ram.setL(c.at + 0x72, 0xb280)
    },
    // With the sprite object at $4265, up to $3FE6 on at $D3D8; else slot 1 at $401A on at $CD20, or at $4080 on
    // at $CD36
    0xccea: (c, { ram }) => {
      if (ram.w(OBJECT_Y) === 0x4265) {
        if (signed(c.x) <= 0x3fe6) c.pc = 0xd3d8
        return
      }
      if (c.at === slot(1) && c.x === 0x401a) {
        c.pc = 0xcd20
        return
      }
      if (c.x === 0x4080) c.pc = 0xcd36
    },
    // The sprite object on at $E534
    0xcdf4: (_c, { ram }) => ram.setL(OBJECT_SCRIPT, 0xe534),
    // With the sprite object's item gone (0 or less): the door open, on at $CE36 with its death $D18E; shut, on at
    // $CE08
    0xce12: (c, world) => {
      const { ram } = world
      if (ram.sb(OBJECT_ITEM) > 0) return
      if (tileAt(world, DOOR_TILE) !== 0) {
        c.pc = 0xce36
        ram.setL(c.at + DEATH, 0xd18e)
      } else {
        c.pc = 0xce08
      }
    },
    // The object of entry 4 come down to $4200: frame $2E84E, 2 up, on at $CFF8, counter B $64, on the ground
    0xcf04: (c, { ram }) => {
      if (ram.w(0x416) !== 4 || signed(ram.w(OBJECT_Y)) > 0x4200) return
      c.frame = 0x2e84e
      c.y = c.y - 2
      c.pc = 0xcff8
      c.countB = 0x64
      ram.setB(c.at + GROUND, 1)
    },
    // Its +$1A cleared
    0xd188: (c, { ram }) => ram.setL(c.at + 0x1a, 0),
    // With $43E set, on at $D2D0, its talk $B192 and special $B19A; else with the sprite object's item under $32,
    // on at $D3BE
    0xd2a4: (c, { ram }) => {
      if (ram.b(CAVES_43E)) {
        c.pc = 0xd2d0
        ram.setL(c.at + 0x22, 0xb192)
        ram.setL(c.at + 0x72, 0xb19a)
        return
      }
      if (ram.sb(OBJECT_ITEM) < 0x32) c.pc = 0xd3be
    },
    // Struck: slot 1 on at $C07A, this on at $D36A, its talk $B1A4 and special $B1AC
    0xd346: (c, { ram }) => {
      if (!c.flash) return
      ram.setL(slot(1) + PC, 0xc07a)
      c.pc = 0xd36a
      ram.setL(c.at + 0x22, 0xb1a4)
      ram.setL(c.at + 0x72, 0xb1ac)
    },
    // The sprite object becomes item $32 (frame $31FD4, on at $E67E)
    0xd418: (_c, { ram }) => {
      ram.setB(OBJECT_ITEM, 0x32)
      ram.setL(OBJECT_FRAME, 0x31fd4)
      ram.setL(OBJECT_SCRIPT, 0xe67e)
    },
    // With the camera up to $40E8 and short of $3DBC: tune 2, on at $D45E
    0xd43a: (c, world) => {
      const { ram } = world
      if (signed(ram.w(CAMERA_Y)) > 0x40e8 || signed(ram.w(CAMERA_X)) >= 0x3dbc) return
      tune(world, 2)
      c.pc = 0xd45e
    },
    // A thrower above: the camera and the thrower on the same level (the camera from $4200 down, it at $4200 on, the
    // camera short of $3F5E; or the camera up to $40E8, it up to $4200, the camera short of $3DD6): beyond $17F on
    // from the camera on at $D510; else with slot 11 free it throws (on at $D484)
    0xd4bc: (c, { ram }) => {
      const cy = signed(ram.w(CAMERA_Y))
      const cx = signed(ram.w(CAMERA_X))
      const y = signed(c.y)
      if (cy > 0x40e8) {
        if (cy < 0x4200 || y < 0x4200 || cx >= 0x3f5e) return
      } else {
        if (y > 0x4200 || cx >= 0x3dd6) return
      }
      if (onScreen(c, ram) > 0x17f) {
        c.pc = 0xd510
        return
      }
      if (ram.w(slot(11)) === 0) c.pc = 0xd484
    },
    // The same facing the other way: nearer than $17D on at $D59A; else with slot 11 free it throws (on at $D51E)
    0xd556: (c, { ram }) => {
      const cy = signed(ram.w(CAMERA_Y))
      const y = signed(c.y)
      if (cy > 0x40e8) {
        if (cy < 0x4200 || y < 0x4200) return
      } else if (y > 0x4200) {
        return
      }
      if (onScreen(c, ram) < 0x17d) {
        c.pc = 0xd59a
        return
      }
      if (ram.w(slot(11)) === 0) c.pc = 0xd51e
    },
    // With the camera up to $40E8 and short of $3DBC, on at $D644 and 4 up (6 with frame $3EF78)
    0xd61a: (c, { ram }) => {
      if (signed(ram.w(CAMERA_Y)) > 0x40e8 || signed(ram.w(CAMERA_X)) >= 0x3dbc) return
      c.pc = 0xd644
      if (c.frame === 0x3ef78) c.y = c.y - 2
      c.y = c.y - 4
    },
    // A thrower: with the camera short of $3DD6, beyond $17F on from it on at $D6D0, else with slot 10 free it
    // throws (on at $D66E)
    0xd6a6: (c, { ram }) => {
      if (signed(ram.w(CAMERA_X)) >= 0x3dd6) return
      if (onScreen(c, ram) > 0x17f) {
        c.pc = 0xd6d0
        return
      }
      if (ram.w(slot(10)) === 0) c.pc = 0xd66e
    },
    // The same facing the other way: nearer than $17D on at $D660, else with slot 10 free it throws (on at $D6DE)
    0xd716: (c, { ram }) => {
      if (onScreen(c, ram) < 0x17d) {
        c.pc = 0xd660
        return
      }
      if (ram.w(slot(10)) === 0) c.pc = 0xd6de
    },
    // Gone off the screen's right ($220 on from the camera), or near its left ($CC or less): on at $C986
    0xd77a: (c, { ram }) => { if (onScreen(c, ram) >= 0x220) c.pc = 0xc986 },
    0xd7d0: (c, { ram }) => { if (onScreen(c, ram) <= 0xcc) c.pc = 0xc986 },
    // The pair (slots 6 and 7): when the other has gone or has no energy left, tune 4
    0xd7fe: (c, world) => {
      const { ram } = world
      if (c.at === slot(6)) {
        if (ram.b(slot(7)) !== 0 && ram.sb(slot(7) + ENERGY) > 0) return
      } else if (ram.w(slot(6)) !== 0 && ram.sb(slot(6) + ENERGY) > 0) {
        return
      }
      world.ram.setB(TUNE, 4)
      world.tune(4)
    },
    // With slot 11 free: the camera at $4102 to $4129, or slot 2 or slot 3 at $415A to $418A, on at $D878
    0xd838: (c, { ram }) => {
      if (ram.w(slot(11)) !== 0) return
      const within = (y: number): boolean => y >= 0x415a && y <= 0x418a
      const cy = signed(ram.w(CAMERA_Y))
      if ((cy >= 0x4102 && cy <= 0x4129) || within(ram.sw(slot(2) + Y)) || within(ram.sw(slot(3) + Y))) c.pc = 0xd878
    },
    // A falling stone at $402F to $4048: slot 2 (or else slot 3), alive at $4030 and within its fall ($2E above to $E
    // below), is crushed (its death)
    0xd900: (c, { ram }) => {
      const crushed = (s: number): boolean | null => {
        if (ram.sb(s + ENERGY) <= 0 || ram.w(s + X) !== 0x4030) return null
        const x = signed(c.x)
        if (x < 0x402f || x > 0x4048) return false
        const d = signed(ram.w(s + Y) - c.y)
        if (d >= 0xe || d <= -0x2e) return false
        GoblinsRoutines.crush(ram, s)
        return true
      }
      if (crushed(slot(2)) === null) crushed(slot(3))
    },
    // Slot 2 flashes
    0xda26: (_c, { ram }) => ram.setB(slot(2) + FLASH, 4),
    // Slot 2 worn down: one energy less; with none left it is harmless and dies
    0xda2e: (_c, { ram }) => {
      const s = slot(2)
      if (ram.sb(s + ENERGY) <= 0) return
      const e = ram.sb(s + ENERGY) - 1
      ram.setB(s + ENERGY, e)
      if (e > 0) return
      ram.setB(s + DAMAGE, 0)
      ram.setL(s + PC, ram.l(s + DEATH))
    },
    // With slot 2's energy gone, on at $D9CC
    0xda46: (c, { ram }) => { if (ram.sb(slot(2) + ENERGY) <= 0) c.pc = 0xd9cc },
    // At one of four places along (the table at $DBFA), at $42CF
    0xdbe0: (c, world) => {
      c.x = world.ram.w(0xdbfa + masked(world, 3) * 2)
      c.y = 0x42cf
    }
  }

  /** A creature crushed ($D92E): no energy, its death script, off the ground. */
  static crush (ram: Ram, s: number): void {
    ram.setB(s + ENERGY, 0)
    ram.setL(s + PC, ram.l(s + DEATH))
    ram.setB(s + GROUND, 0)
  }
}
