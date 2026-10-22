import type { Copper } from './Copper.ts'
import type { Creatures } from './Creatures.ts'
import type { SpriteObject } from './SpriteObject.ts'
import type { Foreground } from './Foreground.ts'
import type { Ground } from './Ground.ts'
import type { Landscape } from './Landscape.ts'
import type { CameraRange, ExitData, PlaceData } from './types.ts'

/** The camera as the original keeps it, in its own values. */
export interface Camera {
  x: number
  y: number
}

/**
 * A place of the world: its foreground and ground (its tiles over the shared map), its colours by row, its distant
 * landscape (or none), the rows the foreground is in front of the hero, its creatures, and its ways out. The original keeps its
 * camera in its own values, which the place turns into world pixels; the exits are found by the camera.
 */
export class Place {
  declare data: PlaceData
  declare foreground: Foreground
  declare ground: Ground
  declare copper: Copper
  declare landscape: Landscape | null
  declare heroBehind: [number, number]
  declare creatures: Creatures | null
  declare object: SpriteObject | null

  constructor ({ data, foreground, ground, copper, landscape, heroBehind, creatures = null, object = null }: { data: PlaceData, foreground: Foreground, ground: Ground, copper: Copper, landscape: Landscape | null, heroBehind: [number, number], creatures?: Creatures | null, object?: SpriteObject | null }) {
    this.data = data
    this.foreground = foreground
    this.ground = ground
    this.copper = copper
    this.landscape = landscape
    this.heroBehind = heroBehind
    this.creatures = creatures
    this.object = object
  }

  get name (): string { return this.data.name }

  /** The original's camera for the screen's top left in world pixels, and back. */
  camera (left: number, top: number): Camera {
    return { x: left + this.data.screenLeft, y: top + this.data.screenTop }
  }

  screen (camera: Camera): { left: number, top: number } {
    return { left: camera.x - this.data.screenLeft, top: camera.y - this.data.screenTop }
  }

  /** The way out the camera is at (with up held or not), or null. The ways out by an event, and through the water
   * (taken only swimming, PlayMode.water), are not met so. */
  exitAt (camera: Camera, up: boolean): ExitData | null {
    return this.data.exits.find((e) => {
      if (e.kind === 'event' || e.kind === 'water') return false
      if (e.kind === 'up' && !up) return false
      return Place.within(camera.x, e.at.x) && Place.within(camera.y, e.at.y)
    }) ?? null
  }

  /** Whether a value is a camera value or in a range (no value or range: any). */
  static within (value: number, range: CameraRange | undefined): boolean {
    if (range === undefined) return true
    if (typeof range === 'number') return value === range
    return value >= range[0] && value <= range[1]
  }
}
