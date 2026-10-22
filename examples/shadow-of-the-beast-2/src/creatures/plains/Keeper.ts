import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/**
 * The pit's keeper of the beast (group 6, slot 0, $B364; unseen): each frame it bobs the beast in the slot after
 * its own along a wave, and walks it: left while it has leftward steps to take (down to LEFTMOST), right while
 * rightward (up to RIGHTMOST), and with none, with the camera up to CAMERA_NEAR a long walk right, with the beast
 * within NEAR of the camera a short one, within FAR by chance a stay of up to STAY. Hit with anything but the heavy
 * item in hand, the beast heals the point and its flash stops. Gone when the beast dies.
 */
export class Keeper extends PlainsKind {
  static readonly BEAST_SLOT = 1
  /** The wave it bobs the beast along (a line a frame), over and over */
  static readonly WAVE = [
    1, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0,
    -1, 0, -1, -1, -2, -2, -2, -2, -2, -2, -2, -1, -1, 0, -1, 0, 0, 0, 0, 0, 0
  ]
  static readonly STRIDE = 2
  static readonly LEFTMOST = 18320
  static readonly RIGHTMOST = 18840
  static readonly CAMERA_NEAR = 17914
  static readonly LONG_WALK = 100
  static readonly NEAR = 376
  static readonly SHORT_WALK = 30
  static readonly FAR = 498
  static readonly STAY_CHANCE = 8
  static readonly STAY = 32
  /** The item in hand whose hits the beast keeps, and the flash a hit gives */
  static readonly HEAVY_ITEM = 16
  static readonly FLASH = 4

  /** Where along the wave it is; the beast's walk: steps left to take (above 0) or right (below) */
  declare wave: number
  declare walk: number

  constructor (...args: ConstructorParameters<typeof PlainsKind>) {
    super(...args)
    this.wave = 0
    this.walk = 0
  }

  * life (): Turns {
    for (;;) {
      this.keep()
      yield
    }
  }

  /** A frame's keeping ($B36E). */
  keep (): void {
    const beast = this.slot(Keeper.BEAST_SLOT)
    let bob = Keeper.WAVE[this.wave]
    if (bob === undefined) {
      bob = 0
      this.wave = 0
    } else {
      this.wave++
    }
    beast.y += bob
    const bx = signed(beast.x)
    if (this.walk > 0) {
      if (bx >= Keeper.LEFTMOST) {
        this.walk--
        beast.x = bx - Keeper.STRIDE
      } else {
        this.walk = 0
      }
    } else if (this.walk < 0) {
      if (bx >= Keeper.RIGHTMOST) {
        this.walk = 0
      } else {
        this.walk++
        beast.x = bx + Keeper.STRIDE
      }
    } else if (this.camera.x <= Keeper.CAMERA_NEAR) {
      this.walk = -Keeper.LONG_WALK
    } else {
      const d = signed(bx - this.camera.x)
      if (d <= Keeper.NEAR) this.walk = -Keeper.SHORT_WALK
      else if (d <= Keeper.FAR && (this.random() & (Keeper.STAY_CHANCE - 1)) === 0) this.walk = this.random() & (Keeper.STAY - 1)
    }
    if (beast.flash === Keeper.FLASH && this.hero.inHand !== Keeper.HEAVY_ITEM) {
      beast.energy = beast.energy + 1
      beast.flash = 0
    }
  }
}
