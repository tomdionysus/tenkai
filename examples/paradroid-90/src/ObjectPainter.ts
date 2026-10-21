// Draws the server's objects as the original draws them, into the play screen's surface, in the order
// sent: sprites from the frame table (clipped to their clip box), a sprite's shadow (the colours under its mask one
// shade darker: bit 0 cleared) offset by its band, wide objects drawn as two frames, points of colour and filled boxes.
// The frames are an IndexedSheet (see PictureSheets); a frame's offset from the object's point is the frame table's.

import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { Picture } from '../common/types.ts'
import type { PictureSheets } from './PictureSheets.ts'

/** A rectangle drawn within. */
interface Clip {
  x: number
  y: number
  width: number
  height: number
}

const SPRITE = 0x04
const SHADOW = 0x28
const DOUBLE = 0x18
const POINT = 0x14
const POINT_SHADOWED = 0x34
const KEPT = 0x3c
const SHADOWED = 0x40
const BOX = 0x30

const SHADOW_DEPTH = 8 // the depth at which a shadow lies right under its sprite; it moves a pixel each way for four more
const SHADE = 0x10 // a point's colour that clears plane 0, a shade darker
const POINT_COLOUR = 0x1f // a point's colour, or a plane to clear (16 on)
const BOX_COLOUR = 0xf
const COLOURS = 16
const PLANES = 4

export class ObjectPainter {
  declare sheet: IndexedSheet
  declare frames: { dx: number, dy: number }[]

  /**
   * @param options
   * @param options.pictures the frames (`frames`) and their offsets (`frameOffsets`)
   */
  constructor ({ pictures }: { pictures: PictureSheets }) {
    this.sheet = pictures.frames
    this.frames = pictures.frameOffsets
  }

  /** Draws every object onto `target`. */
  paint (target: IndexedSurface, objects: Picture[]): void {
    for (const o of objects) this.object(target, o)
  }

  object (target: IndexedSurface, [draw, frame, x, y, depth, colour, top, bottom, left, right, offset, base, step]: Picture): void {
    const clip: Clip = { x: left, y: top, width: right - left, height: bottom - top }
    const lift = (((depth - SHADOW_DEPTH) & 0xffff) >>> 2) & 0xffff
    switch (draw) {
      case SPRITE:
      case KEPT:
        return this.sprite(target, frame, x, y, clip)
      case SHADOW:
        return this.shadow(target, frame, x, y, clip)
      case SHADOWED:
        if (lift) this.shadow(target, frame, x + lift, y + lift, clip)
        return this.sprite(target, frame, x, y, clip)
      case DOUBLE:
        if (offset >= 0) {
          this.sprite(target, frame, x, y, clip)
          return this.sprite(target, frame + 1, x + offset, y, clip)
        }
        this.sprite(target, frame + 1, x, y, clip)
        return this.sprite(target, frame, x - offset, y, clip)
      case POINT:
        return this.point(target, x, y, step, clip)
      case BOX:
        return this.box(target, top, bottom, left, right, step)
      case POINT_SHADOWED:
        this.point(target, x, y, step, clip)
        if (lift) this.point(target, x + lift, y + lift, SHADE, clip)
        break
      default:
    }
  }

  sprite (target: IndexedSurface, frame: number, x: number, y: number, clip: Clip): void {
    const f = this.frames[frame]
    if (!f) return
    this.sheet.draw(target, frame, x + f.dx, y + f.dy, { clip })
  }

  shadow (target: IndexedSurface, frame: number, x: number, y: number, clip: Clip): void {
    const f = this.frames[frame]
    if (!f) return
    // A frame with an offset is on the sheet
    target.shade(this.sheet.get(frame) as IndexedSurface, { dx: x + f.dx, dy: y + f.dy, table: ObjectPainter.darker, clip })
  }

  // A shade darker: bit 0 of the colour cleared
  static darker (c: number): number { return c & ~1 }

  // A box: the clip's rectangle (from an 8-pixel column, its width in 16-pixel steps) filled with a fill pattern (pattern n is colour n)
  box (target: IndexedSurface, top: number, bottom: number, left: number, right: number, step: number): void {
    const x0 = (left >> 3) * 8
    const width = (((right >> 3) - (left >> 3)) >> 1) * 16
    target.fill(x0, top, width, bottom - top, step & BOX_COLOUR)
  }

  // A point: colours 0-15 drawn as they are, 16-19 clear one plane (a shade darker), others nothing
  point (target: IndexedSurface, x: number, y: number, step: number, clip: Clip): void {
    if (x < clip.x || x >= clip.x + clip.width || y < clip.y || y >= clip.y + clip.height) return
    const n = step & POINT_COLOUR
    const at = y * target.width + x
    if (n < COLOURS) target.pixels[at] = n
    else if (n < COLOURS + PLANES) target.pixels[at] &= ~(1 << (n - COLOURS))
  }
}
