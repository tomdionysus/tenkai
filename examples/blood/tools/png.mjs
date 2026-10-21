// PNG files written on Tenkai's PNG: grey (one byte a pixel), RGBA (four), or indexed (one, with a palette).
import zlib from 'zlib'
import { PNG } from '../../../index.js'

/**
 * @param {object} o { width, height, pixels, type: 'grey' | 'rgba' | 'indexed', palette (768 bytes, for indexed), transparent (an index, optional) }
 * @returns {Buffer} the file
 */
export function png (o) {
  const image = { width: o.width, height: o.height, data: o.pixels, channels: o.type === 'rgba' ? 4 : 1 }
  if (o.type === 'indexed') { image.palette = o.palette; image.transparency = o.transparent }
  return Buffer.from(PNG.encode(image, (b) => zlib.deflateSync(b, { level: 9 })))
}
