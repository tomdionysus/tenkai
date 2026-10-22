import type { IndexedSurface } from '../../../index.ts'
import type { Clip } from './types.ts'

/**
 * The place's distant landscape (the Amiga's playfield 2): one picture as wide as it repeats, scrolled slower than
 * the foreground and standing still vertically.
 */
export class Landscape {
  declare picture: IndexedSurface
  /** Its pixels for each of the camera's */
  declare speed: number
  /** Its column at the screen's left when the camera is at 0 */
  declare phase: number

  constructor ({ picture, speed, phase }: { picture: IndexedSurface, speed: number, phase: number }) {
    this.picture = picture
    this.speed = speed
    this.phase = phase
  }

  /** Its column at the screen's left for the camera's x. */
  left (cameraX: number): number {
    const w = this.picture.width
    return ((Math.floor(cameraX * this.speed) + this.phase) % w + w) % w
  }

  /** Draw it into the frame from its top, round from its right edge to its left. */
  draw (frame: IndexedSurface, cameraX: number, clip?: Clip): void {
    const w = this.picture.width
    const left = this.left(cameraX)
    for (let dx = -left; dx < frame.width; dx += w) frame.blit(this.picture, { dx, clip })
  }
}
