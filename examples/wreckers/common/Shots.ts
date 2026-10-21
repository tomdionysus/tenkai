// Shots, as the original handles them (firing, the update and the wall test; notes/weapons.md): up to
// 32 at once, each moving in one of the four directions a tick at a time until its life runs out, it hits a
// wall, or it hits a character.

import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type { ShotsData } from './types.ts'
import type IsometricWorld from '../../../lib/IsometricWorld.ts'
import type { Collider, Region } from '../../../lib/IsometricWorld.ts'

const SPEED: [number, number][] = [[8, 0], [0, 8], [-8, 0], [0, -8]]
const MAX = 32

/** A shot: where it is, its direction and class, its life, whether bursting, and the region it is in. */
export interface Shot {
  x: number
  y: number
  z: number
  dir: number
  cls: number
  life: number
  bursting: boolean
  region?: Region | null
}

/** A character a shot can hit: its id, where it is, its sprite's height, and what a hit does. */
export interface ShotTarget {
  id: number
  x: number
  y: number
  z: number
  height: number
  hit (shot: Shot): void
}

/** A shot as a snapshot keeps it: its region by name. */
export type ShotSnapshot = Copied<Shot, 'region'> & { region: string | null }

/** The shots in flight as plain data. */
export interface ShotsSnapshot {
  list: ShotSnapshot[]
}

export class Shots {
  declare world: IsometricWorld
  declare muzzle: number[][][]
  declare stops: Set<number>
  declare list: Shot[]

  /**
   * @param world
   * @param data The exported shots.json: muzzle offsets per class and facing, rectangle types that stop shots
   */
  constructor (world: IsometricWorld, data: ShotsData) {
    this.world = world
    this.muzzle = data.muzzle
    this.stops = new Set(data.stops)
    this.list = []
  }

  /**
   * Fire from a shooter at (x, y, z) facing 0 to 3 (+X, +Y, -X, -Y), of a class (0 the officer, 1 and 2 droids,
   * 3 aliens). Returns the shot, or null if all 32 are in use.
   */
  fire (x: number, y: number, z: number, facing: number, cls: number): Shot | null {
    if (this.list.length >= MAX) return null
    const [dx, dy, dz, , life] = this.muzzle[cls][facing]
    const shot: Shot = { x: x + dx, y: y + dy, z: z + dz, dir: facing, cls, life, bursting: false }
    shot.region = this.world.regionAt(shot.x, shot.y, shot.z)
    // A shot born inside a wall bursts at once
    const wall = this.wallAt(shot, shot.x, shot.y)
    if (wall) this.burst(shot, wall)
    this.list.push(shot)
    return shot
  }

  /**
   * Move every shot one tick. `targets` are the characters a shot can hit, each { id, x, y, z, height, hit(shot) }:
   * a shot hits one within 4 in X and Y and less than its sprite's height in Z. Alien spit (class 3)
   * hits only officers and droids (ids up to 10), the others anyone.
   */
  tick (targets: ShotTarget[] = []): void {
    for (const shot of this.list.slice()) {
      if (--shot.life <= 0) {
        this.list.splice(this.list.indexOf(shot), 1)
        continue
      }
      if (shot.bursting) continue
      // Alien spit holds still on its first update (velocity 0), but is tested against characters and walls
      // there all the same, so a spit fired at point blank hits at once
      const hold = shot.cls === 3 && shot.life === 23
      const [vx, vy] = hold ? [0, 0] : SPEED[shot.dir]
      const speed = shot.cls === 3 ? 5 / 8 : 1
      const nx = shot.x + vx * speed
      const ny = shot.y + vy * speed
      shot.region = this.world.regionAt(nx, ny, shot.z)
      // Characters first, at the candidate position, then walls; only then the move
      const target = targets.find((t) => (shot.cls !== 3 || t.id <= 10) && Math.abs(t.x - nx) <= 4 && Math.abs(t.y - ny) <= 4 && Math.abs(t.z - shot.z) < t.height)
      if (target) {
        // The shot bursts on the character, 2 short of its middle
        const [dx, dy] = SPEED[shot.dir]
        shot.x = target.x - Math.sign(dx) * 2
        shot.y = target.y - Math.sign(dy) * 2
        shot.bursting = true
        shot.life = 4
        target.hit(shot)
        continue
      }
      const wall = this.wallAt(shot, nx, ny)
      if (wall) {
        this.burst(shot, wall)
        continue
      }
      shot.x = nx
      shot.y = ny
    }
  }

  /**
   * The first collider of the shot's region, of a type that stops shots, that the shot's short segment across
   * its line of travel touches at (x, y): along X from X - 6 to X + 4 at Y, along Y from Y - 6 to Y + 6 at X.
   * (Colliders include their low edges and exclude their high ones, the original's rule shifted by one.)
   */
  wallAt (shot: Shot, x: number, y: number): Collider | null {
    if (!shot.region) return null
    const alongX = shot.dir === 0 || shot.dir === 2
    const [x0, x1, y0, y1] = alongX ? [x - 6, x + 4, y, y] : [x, x, y - 6, y + 6]
    for (const c of this.world.collidersIn(shot.region)) {
      // (its original type, kept by the station's rules)
      if (!this.stops.has(c.kind as number)) continue
      if (x1 >= c.x0 && x0 < c.x1 && y1 >= c.y0 && y0 < c.y1) return c
    }
    return null
  }

  /** Put a shot on the wall it hit, raised to the impact, and start its 4-tick burst. */
  burst (shot: Shot, c: Collider): void {
    switch (shot.dir) {
      case 0: shot.x = c.x0 - 1; shot.z += 8; break
      case 1: shot.x -= 1; shot.y = c.y0; shot.z += 12; break
      case 2: shot.x = c.x1 - 4; shot.y += 3; shot.z += 4; break
      case 3: shot.y = c.y1 - 1; shot.z += 12; break
    }
    shot.bursting = true
    shot.life = 4
  }

  /** The sprite frame to show: the class and direction in flight, then the burst (orange, or green for aliens). */
  frame (shot: Shot): number {
    if (shot.bursting) return (shot.cls === 3 ? 20 : 16) + Math.min(3, 4 - shot.life)
    return shot.cls * 4 + shot.dir
  }

  /** The shots in flight as plain data (each shot's region by its name). */
  snapshot (): ShotsSnapshot {
    return { list: this.list.map((x) => Object.assign(Snapshot.copy(x, ['region']), { region: x.region ? x.region.name : null })) }
  }

  restore (s: ShotsSnapshot): void {
    this.list = s.list.map((x) => Object.assign(Snapshot.clone(x), { region: x.region === null ? null : this.world.regions.find((r) => r.name === x.region) || null }))
  }
}
