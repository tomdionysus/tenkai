/** A rectangle as `[left, top, right, bottom]`, in pixels. */
export type Rectangle = [number, number, number, number]

/** A point as `[x, y]`. */
export type Point = [number, number]

/** A point of the world in three dimensions. */
export interface Point3 {
  x: number
  y: number
  z: number
}

/** A tile of a {@link Sheet} as `[column, row]`; a packed frame as `[frame, 0]`. */
export type Tile = [number, number]

/** A rectangle given by its corner and size. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Something with a size, as an image, a canvas or a surface. */
export interface Size {
  width: number
  height: number
}

/** The options of anything that loads. */
export interface LoadOptions {
  /** Cancels the loading when it aborts: the promise is then rejected with the signal's reason */
  signal?: AbortSignal
}

/** A picture that can be drawn with `drawImage` and has a size in pixels. */
export type Picture = HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap

/** A picture, or something holding one in its `element`, and perhaps the same one decoded in `bitmap` (an {@link Asset}). */
export type PictureSource = Picture | { element?: Picture | null, bitmap?: ImageBitmap | null }

/** Whether a picture source is a picture itself, not a holder of one. */
export function isPicture (source: PictureSource): source is Picture {
  return typeof (source as Partial<Size>).width === 'number'
}

/** The picture to draw of a source: itself, or the one it holds, decoded if it has that; null if it holds none yet. */
export function pictureOf (source: PictureSource | null | undefined): Picture | null {
  if (!source) return null
  return isPicture(source) ? source : source.bitmap || source.element || null
}
