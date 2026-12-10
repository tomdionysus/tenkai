import type { Point3 } from './types.ts'

/**
 * A Ray is a half line in space: what is under a point of the screen, from an {@link OrbitCamera}'s `ray`. It is
 * asked where it meets a flat panel, so a click can be told to be on one, and where on it.
 *
 * @example
const ray = camera.ray(x, y)
const hits = panels.map((panel) => ({ panel, hit: ray.panel(panel) })).filter((h) => h.hit)
hits.sort((a, b) => a.hit.distance - b.hit.distance)   // the nearest first
 */
class Ray {
  declare origin: Point3
  /** The way it goes, of length 1. */
  declare direction: Point3

  /**
   * @param origin Where it starts
   * @param direction The way it goes, of any length but none (it is made 1 long)
   */
  constructor (origin: Point3, direction: Point3) {
    const length = Math.hypot(direction.x, direction.y, direction.z)
    this.origin = { x: origin.x, y: origin.y, z: origin.z }
    this.direction = { x: direction.x / length, y: direction.y / length, z: direction.z / length }
  }

  /** The point so far along it. */
  at (distance: number): Point3 {
    const { origin: o, direction: d } = this
    return { x: o.x + d.x * distance, y: o.y + d.y * distance, z: o.z + d.z * distance }
  }

  /**
   * Where it meets a panel, from either side; null if it misses, runs along it or the panel is behind.
   * @param panel
   */
  panel (panel: Panel): PanelHit | null {
    const { centre, across, up } = panel
    const { origin: o, direction: d } = this
    const nx = across.y * up.z - across.z * up.y
    const ny = across.z * up.x - across.x * up.z
    const nz = across.x * up.y - across.y * up.x
    const facing = d.x * nx + d.y * ny + d.z * nz
    if (Math.abs(facing) < 1e-9) return null
    const distance = ((centre.x - o.x) * nx + (centre.y - o.y) * ny + (centre.z - o.z) * nz) / facing
    if (distance < 0) return null
    const point = this.at(distance)
    const x = point.x - centre.x
    const y = point.y - centre.y
    const z = point.z - centre.z
    const u = x * across.x + y * across.y + z * across.z
    const v = x * up.x + y * up.y + z * up.z
    if (Math.abs(u) > panel.halfWidth || Math.abs(v) > panel.halfHeight) return null
    return { distance, point, u, v }
  }
}

/** A flat rectangle in space. Its axes are of length 1 and square to each other. */
export interface Panel {
  centre: Point3
  /** The way its width runs. */
  across: Point3
  /** The way its height runs. */
  up: Point3
  halfWidth: number
  halfHeight: number
}

/** Where a {@link Ray} meets a {@link Panel}. */
export interface PanelHit {
  /** How far along the ray. */
  distance: number
  point: Point3
  /** How far from the panel's centre along `across`, from `-halfWidth` to `halfWidth`. */
  u: number
  /** Likewise along `up`. */
  v: number
}

export default Ray
