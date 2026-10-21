// Decoding the export's PNGs exactly, on Tenkai's PNG: `inflate(bytes)` is Node's zlib.inflateSync (the image back at
// once) or the browser's PNG.inflate (a promise of it).
import { PNG } from '../../../index.ts'

function decodePNG (bytes, inflate) {
  return PNG.decode(bytes, inflate)
}

export { decodePNG }
