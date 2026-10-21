// The original's back buffer: a buffer offset as screen coordinates (its pictures and fonts are read with Tenkai's
// IndexedSurface.fromImage and BitmapFont.readBits).

export class BackBuffer {
  // The screen position of a back buffer offset (160 bytes a line, 8 bytes per 16 pixels, the odd byte the right 8)
  static xy (offset: number): [number, number] {
    const b = offset % 160
    return [(b >> 3) * 16 + (b & 1) * 8, Math.floor(offset / 160)]
  }
}
