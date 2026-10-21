// Where a player's view takes characters on screen (aliens and droids get their records) and keeps them there.
// A view is the original's view origin { x, y } (the map position of the top left of its 256 by 128 view) and,
// when the player's page has said so, its window { width, height, focusX, focusY } in game pixels (src/Layout.ts):
// then everything in the window and a margin round it streams, so nothing pops in or out on screen. Without a
// window, the original's own rectangles.

import type { MapPoint, ViewOrigin } from './types.ts'

/** A window's rectangle on the map. */
export interface StreamWindow {
  x: number
  y: number
  width: number
  height: number
}

export class StreamArea {
  /** Whether a character at map position p is taken on screen by a view (within the window and 64 round it). */
  static takes (view: ViewOrigin, p: MapPoint): boolean {
    const w = StreamArea.window(view)
    if (!w) return p.x >= view.x - 0x40 && p.x < view.x + 0x140 && p.y >= view.y - 0x40 && p.y < view.y + 0xd0
    return p.x >= w.x - 64 && p.x < w.x + w.width + 64 && p.y >= w.y - 64 && p.y < w.y + w.height + 64
  }

  /** Whether a character on screen at map position p is kept by a view (within the window and 96 round it). */
  static keeps (view: ViewOrigin, p: MapPoint): boolean {
    const w = StreamArea.window(view)
    if (!w) return !(p.x < view.x - 0x60 || p.x > view.x + 0x160 || p.y < view.y - 0x60 || p.y > view.y + 0xf0)
    return !(p.x < w.x - 96 || p.x > w.x + w.width + 96 || p.y < w.y - 96 || p.y > w.y + w.height + 96)
  }

  // The window's rectangle on the map: the original's focus (120, 96 from the origin) at the window's focus
  static window (view: ViewOrigin): StreamWindow | null {
    const w = view.window
    if (!w) return null
    return { x: view.x + 120 - w.focusX, y: view.y + 96 - w.focusY, width: w.width, height: w.height }
  }
}
