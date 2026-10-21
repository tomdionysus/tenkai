// Where the station view looks. The world moves in the original's steps; what is shown slides between them. The
// camera follows to the device pixel (a third of a game pixel at scale 3), not the game pixel: whole game pixels
// would move it 2, 2, 2 ... then 1 a frame at walking pace, a visible hitch. Outside, the view is the original's
// camera (a dead zone across, then a slide) between its ticks; on View Droid, the selected droid's, likewise; else
// the followed character at the layout's focus. A plasmozomb's tread shakes the view up and down for a few frames.

import { Shake } from '../../../index.ts'
import type { IsometricScene, WorldPosition } from '../../../index.ts'
import type { Layout } from './Layout.ts'
import type { MapPoint } from '../common/types.ts'

/** The parts of a {@link ViewCamera}. */
export interface ViewCameraParts {
  view: Pick<IsometricScene, 'glide' | 'centerOn' | 'y'>
  layout: Pick<Layout, 'camera' | 'focusX' | 'focusY' | 'view'>
  scale: () => number
}

export class ViewCamera {
  declare view: Pick<IsometricScene, 'glide' | 'centerOn' | 'y'>
  declare layout: Pick<Layout, 'camera' | 'focusX' | 'focusY' | 'view'>
  declare scale: () => number
  declare scrollFrom: MapPoint | null
  declare droidFrom: MapPoint | null
  declare shaker: Shake

  /**
   * @param parts
   * @param parts.view The station view
   * @param parts.layout The window's layout (the focus, a camera of the original's moved for the window)
   * @param parts.scale `scale()`: screen pixels to a game pixel now
   */
  constructor ({ view, layout, scale }: ViewCameraParts) {
    this.view = view
    this.layout = layout
    this.scale = scale
    this.scrollFrom = null
    this.droidFrom = null
    this.shaker = new Shake({ pattern: [] })
  }

  /** A logic tick has passed: the cameras as they were, to glide from. */
  tick (outsideScroll: MapPoint | null | undefined, droidCamera: MapPoint | null | undefined): void {
    this.scrollFrom = outsideScroll ? { x: outsideScroll.x, y: outsideScroll.y } : null
    this.droidFrom = droidCamera ? { x: droidCamera.x, y: droidCamera.y } : null
  }

  /** The view shaken for `frames` frames: up 2 and down 2 by turns, up first on an odd count. */
  shake (frames: number): void {
    this.shaker.pattern = Array.from({ length: frames }, (_, i): [number, number] => [0, (frames - i) & 1 ? 2 : -2])
    this.shaker.start()
  }

  /**
   * One frame.
   * @param a How far into the next tick, 0 to 1
   * @param outsideScroll The original's outside camera while the officer is outside, else null
   * @param droidCamera The View Droid camera while viewing, else null
   * @param followed The world position the view follows otherwise
   */
  update (a: number, outsideScroll: MapPoint | null | undefined, droidCamera: MapPoint | null | undefined, followed: WorldPosition): void {
    const snap = 1 / this.scale()
    const l = this.layout
    if (outsideScroll) {
      const c = l.camera(outsideScroll)
      this.view.glide(this.scrollFrom ? l.camera(this.scrollFrom) : c, c, a, snap)
    } else if (droidCamera) {
      const c = l.camera(droidCamera)
      this.view.glide(this.droidFrom ? l.camera(this.droidFrom) : c, c, a, snap)
    } else this.view.centerOn(followed, l.focusX, l.focusY, snap)
    this.view.y = l.view.y + this.shaker.y
    this.shaker.step()
  }
}
