// PNG files written on Tenkai's PNG: grey (one byte a pixel), RGBA (four), or indexed (one, with a palette).
import zlib from 'zlib'
import { PNG } from '../../../index.ts'
import type { PNGPixels } from '../../../index.ts'

/** The pixels of a PNG to write */
export interface PngInput {
  width: number
  height: number
  pixels: Uint8Array
  type: 'grey' | 'rgba' | 'indexed'
  /** 768 bytes, for indexed */
  palette?: ArrayLike<number>
  /** An index that is clear (optional) */
  transparent?: number
}

/**
 * @param o { width, height, pixels, type: 'grey' | 'rgba' | 'indexed', palette (768 bytes, for indexed), transparent (an index, optional) }
 * @returns the file
 */
export function png (o: PngInput): Buffer {
  const image: PNGPixels = { width: o.width, height: o.height, data: o.pixels, channels: o.type === 'rgba' ? 4 : 1 }
  if (o.type === 'indexed') { image.palette = o.palette; image.transparency = o.transparent }
  return Buffer.from(PNG.encode(image, (b) => zlib.deflateSync(b, { level: 9 })))
}
