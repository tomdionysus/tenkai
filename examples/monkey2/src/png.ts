// Decoding the export's PNGs exactly, on Tenkai's PNG: `inflate(bytes)` is Node's zlib.inflateSync (the image back at
// once) or the browser's PNG.inflate (a promise of it).
import { PNG } from '../../../index.ts'
import type { AsyncCodec, Codec, PNGImage, SyncCodec } from '../../../lib/PNG.ts'

function decodePNG (bytes: Uint8Array, inflate: AsyncCodec): Promise<PNGImage>
function decodePNG (bytes: Uint8Array, inflate: SyncCodec): PNGImage
function decodePNG (bytes: Uint8Array, inflate: Codec): PNGImage | Promise<PNGImage> {
  return PNG.decode(bytes, inflate)
}

export { decodePNG }
