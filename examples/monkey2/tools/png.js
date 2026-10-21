// Writing PNG files from Node on Tenkai's PNG: 8-bit grey, grey with alpha, and RGBA. The game's indexed images are
// stored as grey PNGs whose values are palette indices. Reading them back is Tenkai's PNG too, shared with the browser.
import fs from 'fs'
import zlib from 'zlib'
import { PNG } from '../../../index.js'

/** Encode 8-bit pixels with 1 (grey), 2 (grey and alpha) or 4 (RGBA) channels as a PNG. */
function encodePNG (width, height, channels, data) {
  return Buffer.from(PNG.encode({ width, height, channels, data }, (b) => zlib.deflateSync(b, { level: 9 })))
}

function writePNG (path, width, height, rgba) {
  fs.writeFileSync(path, encodePNG(width, height, 4, rgba))
}

export { encodePNG, writePNG }
