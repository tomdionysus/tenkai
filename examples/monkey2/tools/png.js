// Writing PNG files from Node: 8-bit grey, grey with alpha, and RGBA. The game's indexed images are stored as
// grey PNGs whose values are palette indices. Reading them back is src/png.js, shared with the browser.
import fs from 'fs'
import zlib from 'zlib'

const COLOR_TYPE = { 1: 0, 2: 4, 4: 6 }

function crc32 (buf) {
  var c
  var crc = 0xFFFFFFFF
  for (var n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xFF
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xFFFFFFFF) >>> 0
}

function chunk (type, data) {
  var len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  var td = Buffer.concat([Buffer.from(type), data])
  var crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

/** Encode 8-bit pixels with 1 (grey), 2 (grey and alpha) or 4 (RGBA) channels as a PNG. */
function encodePNG (width, height, channels, data) {
  var stride = width * channels
  var raw = Buffer.alloc((stride + 1) * height)
  for (var y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1)
  }
  var ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = COLOR_TYPE[channels]
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

function writePNG (path, width, height, rgba) {
  fs.writeFileSync(path, encodePNG(width, height, 4, rgba))
}

export { encodePNG, writePNG }
