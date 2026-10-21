/**
 * Cursor draws an image cursor on the canvas, so cursors scale with the game and can be any picture.
 * Hide the system cursor over the canvas (`element.style.cursor = 'none'`) when using it.
 *
 * @example
const cursor = new Cursor()
cursor.define('hand', handImage, 6, 1)
cursor.define('forward', arrowImage, 8, 0)
// in a Scene's draw:
cursor.draw(context, game.mouseX, game.mouseY, hotspots.cursorAt(game.mouseX, game.mouseY, 'hand'))
 */
import type { Picture } from './types.ts'

class Cursor {
  declare cursors: Record<string, CursorImage>
  declare hidden: boolean
  /** How many times it has been hidden and not yet shown again (`hide` and `show`). */
  declare hides: number

  constructor () {
    this.cursors = {}
    this.hidden = false
    this.hides = 0
  }

  /** Hidden until shown as many times: a cut-scene within a cut-scene keeps it hidden until both are over. */
  hide (): void {
    this.hides++
  }

  show (): void {
    this.hides = Math.max(0, this.hides - 1)
  }

  /**
   * Define a cursor.
   * @param id The cursor's name or number
   * @param image The picture
   * @param x The hotspot (the point that clicks) within the picture
   * @param y
   */
  define (id: CursorId, image: Picture, x: number = 0, y: number = 0): void {
    this.cursors[id] = { image, x, y }
  }

  /**
   * Draw a cursor with its hotspot at (x, y).
   * @param context
   * @param x Mouse position
   * @param y
   * @param id The cursor to draw; nothing is drawn if it is undefined or unknown
   */
  draw (context: CanvasRenderingContext2D, x: number | null | undefined, y: number, id: CursorId | null | undefined): void {
    if (this.hidden || this.hides > 0 || x == null || isNaN(x) || isNaN(y)) return
    var c = this.cursors[String(id)]
    if (!c) return
    context.drawImage(c.image, Math.round(x - c.x), Math.round(y - c.y))
  }
}

/** A cursor's name or number. */
export type CursorId = string | number

/** A defined cursor: its picture and the point in it that clicks. */
export interface CursorImage {
  image: Picture
  x: number
  y: number
}

export default Cursor
