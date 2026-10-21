/**
 * Decoding the export's PNGs exactly: 8-bit, non-interlaced grey, grey with alpha, RGB or RGBA, to
 * { width, height, channels, data }. The values come back as stored, with no colour management, which matters
 * because grey values are palette indices and plane bits.
 *
 * `inflate(bytes)` decompresses zlib data. Node passes zlib.inflateSync and gets the image back; the browser
 * passes one using a DecompressionStream, which returns a promise, and gets a promise of the image.
 */
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 }

function decodePNG (bytes, inflate) {
  var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  var width = view.getUint32(16)
  var height = view.getUint32(20)
  var channels = CHANNELS[bytes[25]]
  if (bytes[24] !== 8 || !channels || bytes[28] !== 0) throw new Error('unsupported PNG')
  var idat = []
  var size = 0
  for (var p = 8; p < bytes.length;) {
    var len = view.getUint32(p)
    var type = String.fromCharCode(bytes[p + 4], bytes[p + 5], bytes[p + 6], bytes[p + 7])
    if (type === 'IDAT') {
      idat.push(bytes.subarray(p + 8, p + 8 + len))
      size += len
    }
    p += 12 + len
  }
  var compressed = new Uint8Array(size)
  var at = 0
  for (var part of idat) {
    compressed.set(part, at)
    at += part.length
  }
  var image = (raw) => ({ width, height, channels, data: unfilter(raw, width, height, channels) })
  var raw = inflate(compressed)
  return typeof raw.then === 'function' ? raw.then(image) : image(raw)
}

/** Undo the per-row filters of PNG's filter method 0. */
function unfilter (raw, width, height, channels) {
  var stride = width * channels
  var out = new Uint8Array(stride * height)
  for (var y = 0; y < height; y++) {
    var filter = raw[y * (stride + 1)]
    var line = y * (stride + 1) + 1
    var cur = y * stride
    var prev = cur - stride
    for (var x = 0; x < stride; x++) {
      var a = x >= channels ? out[cur + x - channels] : 0
      var b = y ? out[prev + x] : 0
      var c = y && x >= channels ? out[prev + x - channels] : 0
      var v = raw[line + x]
      switch (filter) {
        case 1: v += a; break
        case 2: v += b; break
        case 3: v += (a + b) >> 1; break
        case 4: {
          var pa = Math.abs(b - c)
          var pb = Math.abs(a - c)
          var pc = Math.abs(a + b - 2 * c)
          v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c)
          break
        }
      }
      out[cur + x] = v & 0xFF
    }
  }
  return out
}

export { decodePNG }
