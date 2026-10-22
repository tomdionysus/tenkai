import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The trapdoor in the ground above the mount (groups 5 and 6, slot 3, $BDB6): each frame it looks for the camera
 * over it with the hero neither rising high in a jump nor carried; then the ground's tile goes, the game notes it
 * open, and it falls through two frames and is gone for good.
 */
export class Trapdoor extends KaramoonKind {
  /** The camera's x and y ranges it opens in */
  static readonly CAMERA_X: [number, number] = [18688, 18782]
  static readonly CAMERA_Y: [number, number] = [16507, 16511]
  /** The hero's jump with more rising steps than this left keeps it shut */
  static readonly RISING = 4
  /** The map's tile it opens: column and row */
  static readonly TILE: [number, number] = [229, 16]
  static readonly FALL_WAIT = 5

  /** A look ($BDD2): opened, with the camera over it and the hero on the ground. */
  opens (): boolean {
    const cx = signed(this.camera.x)
    const cy = signed(this.camera.y)
    if (cx < Trapdoor.CAMERA_X[0] || cx > Trapdoor.CAMERA_X[1] || cy < Trapdoor.CAMERA_Y[0] || cy > Trapdoor.CAMERA_Y[1]) return false
    if (this.hero.jumpLeft > Trapdoor.RISING || this.hero.carried !== 0) return false
    this.world.setTile(Trapdoor.TILE[0], Trapdoor.TILE[1], 0)
    this.world.flags.trapdoorOpen = 1
    return true
  }

  * life (): Turns {
    for (;;) {
      if (this.opens()) this.become(this.falling())
      yield
    }
  }

  /** Falling through ($BDC0). */
  * falling (): Turns {
    this.show('trapdoor-1')
    yield * this.waitB(Trapdoor.FALL_WAIT)
    this.show('trapdoor-2')
    yield * this.waitB(Trapdoor.FALL_WAIT)
    this.kill()
  }
}
