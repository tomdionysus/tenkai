/**
 * An IndexedSurface is a picture made of palette indices rather than colours: a width, a height and one
 * number per pixel, shown through a {@link Palette}. Palette games draw everything this way, so that colour
 * cycling, fades and shadow tables work on whatever is on screen.
 *
 * A surface is either opaque, with pixels 0 to 255 in a Uint8Array, or `transparent`, with pixels in an
 * Int16Array where -1 means "nothing here". Transparent surfaces make overlays: drawn over another surface,
 * only their set pixels show.
 *
 * @example
const frame = new IndexedSurface({ width: 320, height: 200 })
const room = new IndexedSurface({ width: 640, height: 144, pixels: roomPixels })
const text = new IndexedSurface({ width: 320, height: 200, transparent: true })
// Show the room scrolled 100 pixels right, under the status line, with the text over it
frame.blit(room, { sx: 100, w: 320, dy: 16 })
frame.blit(text)
 */
class IndexedSurface {
  /**
   * @param {object} options
   * @param {integer} options.width
   * @param {integer} options.height
   * @param {boolean} options.transparent Pixels may be -1, meaning transparent (optional, default false)
   * @param {Uint8Array|Int16Array} options.pixels Pixels to use, row by row, not copied (optional, default
   * all 0, or all -1 when transparent)
   */
  constructor (options = {}) {
    this.width = options.width
    this.height = options.height
    this.transparent = !!options.transparent
    var Type = this.transparent ? Int16Array : Uint8Array
    this.pixels = options.pixels || new Type(this.width * this.height)
    if (!options.pixels && this.transparent) this.pixels.fill(-1)
  }

  /**
   * Set every pixel to a colour.
   * @param {integer} color (optional, default -1 for transparent surfaces, otherwise 0)
   */
  clear (color = this.transparent ? -1 : 0) {
    this.pixels.fill(color)
  }

  /**
   * Fill a rectangle, clipped to the surface.
   * @param {integer} x
   * @param {integer} y
   * @param {integer} w
   * @param {integer} h
   * @param {integer} color
   */
  fill (x, y, w, h, color) {
    var x0 = Math.max(0, x)
    var x1 = Math.min(this.width, x + w)
    var y1 = Math.min(this.height, y + h)
    if (x0 >= x1) return
    for (var yy = Math.max(0, y); yy < y1; yy++) this.pixels.fill(color, yy * this.width + x0, yy * this.width + x1)
  }

  /**
   * One pixel; outside the surface, -1 for transparent surfaces and 0 otherwise.
   * @param {integer} x
   * @param {integer} y
   * @returns {integer}
   */
  get (x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return this.transparent ? -1 : 0
    return this.pixels[y * this.width + x]
  }

  /**
   * Set one pixel, if it is on the surface.
   * @param {integer} x
   * @param {integer} y
   * @param {integer} color
   */
  set (x, y, color) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return
    this.pixels[y * this.width + x] = color
  }

  /**
   * A line one pixel wide, clipped to the surface: `length` pixels from (x, y), to the right or, when `vertical`,
   * down.
   * @param {integer} x
   * @param {integer} y
   * @param {integer} length
   * @param {integer} color
   * @param {boolean} vertical (optional, default false)
   */
  line (x, y, length, color, vertical = false) {
    for (var i = 0; i < length; i++) {
      if (vertical) this.set(x, y + i, color)
      else this.set(x + i, y, color)
    }
  }

  /**
   * A rectangle's edges, one pixel wide, clipped to the surface: the top and left in `color`, the bottom and right
   * in `color2` (the same colour unless given: a bevel's light and dark sides).
   * @param {integer} x
   * @param {integer} y
   * @param {integer} w
   * @param {integer} h
   * @param {integer} color
   * @param {integer} color2 (optional, default `color`)
   */
  outline (x, y, w, h, color, color2 = color, options = {}) {
    if (w <= 0 || h <= 0) return
    if (options.corners === 'first') {
      // The top and left drawn last: the top-right and bottom-left corners in `color`
      this.fill(x, y + h - 1, w, 1, color2)
      this.fill(x + w - 1, y, 1, h, color2)
      this.fill(x, y, w, 1, color)
      this.fill(x, y, 1, h, color)
      return
    }
    this.fill(x, y, w, 1, color)
    this.fill(x, y, 1, h, color)
    this.fill(x, y + h - 1, w, 1, color2)
    this.fill(x + w - 1, y, 1, h, color2)
  }

  /**
   * A one-bit picture, such as a font's glyph: each row is a number whose set bits, highest first, are drawn in
   * `color`; the other pixels are left as they are (ink only), or drawn in `paper` when it is given (a solid cell).
   * Clipped to the surface.
   * @param {integer[]} rows One number per row
   * @param {integer} x Left
   * @param {integer} y Top
   * @param {integer} color
   * @param {integer} width Bits a row (optional, default 8)
   * @param {integer} paper The colour of the clear bits (optional: left as they are)
   */
  bits (rows, x, y, color, width = 8, paper) {
    var top = 1 << (width - 1)
    var solid = paper !== undefined && paper !== null
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r] || 0
      if (!row && !solid) continue
      for (var b = 0; b < width; b++) {
        if (row & (top >>> b)) this.set(x + b, y + r, color)
        else if (solid) this.set(x + b, y + r, paper)
      }
    }
  }

  /**
   * A colour table for `blit`'s `map` and `remap`: every number to itself but `from[k]` to `to[k]`, as a picture
   * drawn in one set of colours is shown in another (a house's, a shadow's).
   * @param {integer[]} from
   * @param {integer[]} to
   * @param {integer} size How many numbers (default 256)
   * @returns {integer[]}
   */
  static table (from, to, size = 256) {
    var table = []
    for (var i = 0; i < size; i++) table[i] = i
    from.forEach(function (f, k) { table[f] = to[k] })
    return table
  }

  /**
   * Every pixel's number mapped through a table (an array, or a function of the number): palette tricks such as
   * darkening a picture by clearing a bit of its numbers, or swapping two colours. Transparent pixels stay so.
   * @param {integer[]|function} table
   * @returns {IndexedSurface} this surface
   */
  remap (table, rect = null) {
    var map = typeof table === 'function' ? table : function (c) { return table[c] === undefined ? c : table[c] }
    var p = this.pixels
    if (!rect) {
      for (var i = 0; i < p.length; i++) if (p[i] >= 0) p[i] = map(p[i])
      return this
    }
    var left = Math.max(0, rect.x)
    var top = Math.max(0, rect.y)
    var right = Math.min(this.width, rect.x + rect.width)
    var bottom = Math.min(this.height, rect.y + rect.height)
    for (var y = top; y < bottom; y++) {
      for (var k = y * this.width + left; k < y * this.width + right; k++) if (p[k] >= 0) p[k] = map(p[k])
    }
    return this
  }

  /**
   * This surface's pixels under a picture's shape put through a colour table: a shadow that darkens whatever it falls
   * on (a table clearing a bit of each number, or one of darker colours), as palette games cast them. The picture's
   * own colours are not drawn; its set pixels (not -1, nor `key`) say where the shadow falls.
   * @param {IndexedSurface} src The shape
   * @param {object} options
   * @param {integer[]|function} options.table What each pixel under the shape becomes (an array, or a function of
   * the number)
   * @param {integer} options.dx Where the shape's top left goes on this surface (optional, default 0)
   * @param {integer} options.dy (optional, default 0)
   * @param {integer} options.key A colour of the shape to treat as not set (optional)
   * @param {object} options.clip Shade only inside this rectangle of this surface: { x, y, width, height } (optional)
   * @returns {IndexedSurface} this surface
   */
  shade (src, options) {
    var table = options.table
    var map = typeof table === 'function' ? table : function (c) { return table[c] === undefined ? c : table[c] }
    var dx = options.dx || 0
    var dy = options.dy || 0
    var key = options.key
    var clip = options.clip || { x: 0, y: 0, width: this.width, height: this.height }
    var left = Math.max(0, clip.x)
    var top = Math.max(0, clip.y)
    var right = Math.min(this.width, clip.x + clip.width)
    var bottom = Math.min(this.height, clip.y + clip.height)
    for (var r = 0; r < src.height; r++) {
      var ty = dy + r
      if (ty < top || ty >= bottom) continue
      for (var c = 0; c < src.width; c++) {
        var tx = dx + c
        if (tx < left || tx >= right) continue
        var v = src.pixels[r * src.width + c]
        if (v < 0 || v === key) continue
        var at = ty * this.width + tx
        this.pixels[at] = map(this.pixels[at])
      }
    }
    return this
  }

  /**
   * The surface turned upside down (its rows in reverse order), in place: a picture drawn the other way up, as the
   * original games mirror a sprite top to bottom.
   * @returns {IndexedSurface} this surface
   */
  flipVertical () {
    var w = this.width
    var p = this.pixels
    for (var top = 0, bottom = this.height - 1; top < bottom; top++, bottom--) {
      var a = top * w
      var b = bottom * w
      for (var x = 0; x < w; x++) {
        var t = p[a + x]
        p[a + x] = p[b + x]
        p[b + x] = t
      }
    }
    return this
  }

  /**
   * Within a rectangle, the pixels of one colour that reach its edge through that colour (four ways) made
   * transparent, and those it encloses left: a round shape's square background cut away and its inside kept, as a
   * knob drawn on black. Only on a transparent surface.
   * @param {object} rect `{ x, y, width, height }`, clipped to the surface
   * @param {integer} colour The background's number
   * @returns {IndexedSurface} this surface
   */
  clearEdges (rect, colour) {
    if (!this.transparent) return this
    var x0 = Math.max(0, rect.x)
    var y0 = Math.max(0, rect.y)
    var x1 = Math.min(this.width, rect.x + rect.width)
    var y1 = Math.min(this.height, rect.y + rect.height)
    var p = this.pixels
    var w = this.width
    var stack = []
    var push = function (x, y) {
      if (x < x0 || y < y0 || x >= x1 || y >= y1 || p[y * w + x] !== colour) return
      p[y * w + x] = -1
      stack.push(x, y)
    }
    for (var x = x0; x < x1; x++) {
      push(x, y0)
      push(x, y1 - 1)
    }
    for (var y = y0; y < y1; y++) {
      push(x0, y)
      push(x1 - 1, y)
    }
    while (stack.length) {
      var sy = stack.pop()
      var sx = stack.pop()
      push(sx + 1, sy)
      push(sx - 1, sy)
      push(sx, sy + 1)
      push(sx, sy - 1)
    }
    return this
  }

  /**
   * The surface as a canvas through a palette: a picture to draw again and again (a sprite sheet in one
   * character's colours, a gauge's graphic). Ranges of rows can take other palettes (`regions`, as
   * {@link IndexedScene}'s); transparent pixels are transparent.
   * @param {Palette} palette
   * @param {object} options
   * @param {object[]} options.regions Other palettes from a row down, each `{ from, palette }`, in order (optional)
   * @param {function} options.createCanvas `createCanvas(width, height)` (default a DOM canvas)
   * @returns {HTMLCanvasElement}
   */
  toCanvas (palette, options = {}) {
    var canvas = options.createCanvas ? options.createCanvas(this.width, this.height) : document.createElement('canvas')
    canvas.width = this.width
    canvas.height = this.height
    var context = canvas.getContext('2d')
    var image = context.createImageData(this.width, this.height)
    var regions = options.regions || []
    this.toRGBA(palette, image.data, 0, regions.length ? regions[0].from : this.height)
    for (var i = 0; i < regions.length; i++) {
      this.toRGBA(regions[i].palette, image.data, regions[i].from, i + 1 < regions.length ? regions[i + 1].from : this.height)
    }
    context.putImageData(image, 0, 0)
    return canvas
  }

  /**
   * A picture (an image or canvas in a palette's colours) as palette numbers: each pixel the first entry of exactly
   * its colour, `missing` (0) for a colour not in the palette, and transparent (-1) where the picture is (alpha
   * under 128). Takes part of the picture when given a rectangle.
   * @param {HTMLImageElement|HTMLCanvasElement} image
   * @param {Palette} palette
   * @param {object} options
   * @param {integer} options.x, options.y, options.width, options.height The part taken (default all)
   * @param {integer} options.missing The number for a colour not in the palette (default 0)
   * @param {function} options.createCanvas `createCanvas(width, height)` (default a DOM canvas)
   * @returns {IndexedSurface} A transparent surface
   */
  static fromImage (image, palette, options = {}) {
    var x = options.x || 0
    var y = options.y || 0
    var width = options.width === undefined ? image.width : options.width
    var height = options.height === undefined ? image.height : options.height
    var canvas = options.createCanvas ? options.createCanvas(width, height) : document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    var context = canvas.getContext('2d')
    context.drawImage(image, -x, -y)
    var d = context.getImageData(0, 0, width, height).data
    var lookup = new Map()
    for (var i = palette.size - 1; i >= 0; i--) {
      var c = palette.get(i)
      lookup.set((c[0] << 16) | (c[1] << 8) | c[2], i)
    }
    var missing = options.missing || 0
    var surface = new IndexedSurface({ width, height, transparent: true })
    var p = surface.pixels
    for (var j = 0; j < p.length; j++) {
      var o = j * 4
      if (d[o + 3] < 128) continue
      var key = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2]
      p[j] = lookup.has(key) ? lookup.get(key) : missing
    }
    return surface
  }

  /**
   * The pixels of a band of whole rows, as a view sharing this surface's memory, for drawing code that
   * works on a plain array.
   * @param {integer} y First row
   * @param {integer} height Number of rows
   * @returns {Uint8Array|Int16Array}
   */
  rows (y, height) {
    return this.pixels.subarray(y * this.width, (y + height) * this.width)
  }

  /**
   * Copy a rectangle of another surface onto this one, clipped to both. Pixels of a transparent source that
   * are -1 are skipped, as are pixels equal to `key` when one is given, and pixels whose `mask` value is 0.
   * @param {IndexedSurface} src
   * @param {object} options
   * @param {integer} options.sx Left of the source rectangle (optional, default 0)
   * @param {integer} options.sy Top of the source rectangle (optional, default 0)
   * @param {integer} options.w Width (optional, default the rest of the source)
   * @param {integer} options.h Height (optional, default the rest of the source)
   * @param {integer} options.dx Where the rectangle goes on this surface (optional, default 0)
   * @param {integer} options.dy (optional, default 0)
   * @param {integer} options.key A colour of the source to treat as transparent (optional)
   * @param {Uint8Array} options.mask One value per source pixel, laid out like it; 0 means do not draw, as
   * for an image with one-bit alpha (optional)
   * @param {integer[]} options.map A colour table: each pixel drawn as `map[colour]` (a glyph's colours in the
   * text's, a sprite in a shadow's) (optional)
   * @param {boolean} options.flip Mirror the rectangle left to right (a sprite facing the other way) (optional)
   * @param {object} options.clip Draw only inside this rectangle of this surface: { x, y, width, height } (a
   * sprite in a map's window) (optional)
   */
  blit (src, options = {}) {
    if (options.flip) return this.blitFlipped(src, options)
    var sx = options.sx || 0
    var sy = options.sy || 0
    var dx = options.dx || 0
    var dy = options.dy || 0
    var w = options.w === undefined ? src.width - sx : options.w
    var h = options.h === undefined ? src.height - sy : options.h
    var clip = options.clip
    if (clip) {
      if (dx < clip.x) { w -= clip.x - dx; sx += clip.x - dx; dx = clip.x }
      if (dy < clip.y) { h -= clip.y - dy; sy += clip.y - dy; dy = clip.y }
      w = Math.min(w, clip.x + clip.width - dx)
      h = Math.min(h, clip.y + clip.height - dy)
    }
    // Clip against the source, then the destination
    if (sx < 0) { w += sx; dx -= sx; sx = 0 }
    if (sy < 0) { h += sy; dy -= sy; sy = 0 }
    if (dx < 0) { w += dx; sx -= dx; dx = 0 }
    if (dy < 0) { h += dy; sy -= dy; dy = 0 }
    w = Math.min(w, src.width - sx, this.width - dx)
    h = Math.min(h, src.height - sy, this.height - dy)
    if (w <= 0 || h <= 0) return
    var sp = src.pixels
    var dp = this.pixels
    var mask = options.mask
    var map = options.map
    var keyed = options.key !== undefined || src.transparent
    var key = options.key === undefined ? -1 : options.key
    for (var y = 0; y < h; y++) {
      var s = (sy + y) * src.width + sx
      var d = (dy + y) * this.width + dx
      if (!keyed && !mask && !map) {
        dp.set(sp.subarray(s, s + w), d)
        continue
      }
      for (var x = 0; x < w; x++) {
        var c = sp[s + x]
        if (c >= 0 && c !== key && (!mask || mask[s + x])) dp[d + x] = map ? map[c] : c
      }
    }
  }

  /**
   * Fills a rectangle of this surface with a rectangle of `src` repeated across and down: a frame's middle stretched
   * to a larger window by repeating a plain stretch or a pattern. `phaseX` and `phaseY` say which column and row of
   * the source the first column and row show, so the repeats can run on into a picture's own pattern. Other options
   * as `blit`'s (`key`, `map`, `mask`).
   * @param {IndexedSurface} src
   * @param {object} options
   * @param {integer} options.sx, options.sy, options.w, options.h The source rectangle
   * @param {integer} options.dx, options.dy, options.width, options.height The rectangle filled
   * @param {integer} options.phaseX, options.phaseY Where in the source rectangle it starts (default 0)
   */
  repeat (src, options) {
    var w = options.w
    var h = options.h
    if (!(w > 0 && h > 0 && options.width > 0 && options.height > 0)) return
    var clip = { x: options.dx, y: options.dy, width: options.width, height: options.height }
    var px = ((options.phaseX || 0) % w + w) % w
    var py = ((options.phaseY || 0) % h + h) % h
    var each = Object.assign({}, options, { clip, w, h })
    for (var y = options.dy - py; y < options.dy + options.height; y += h) {
      for (var x = options.dx - px; x < options.dx + options.width; x += w) {
        each.dx = x
        each.dy = y
        this.blit(src, each)
      }
    }
  }

  // blit with options.flip: the rectangle mirrored, its rightmost column drawn at dx
  blitFlipped (src, options) {
    var sx = options.sx || 0
    var sy = options.sy || 0
    var dx = options.dx || 0
    var dy = options.dy || 0
    var w = options.w === undefined ? src.width - sx : options.w
    var h = options.h === undefined ? src.height - sy : options.h
    var map = options.map
    var mask = options.mask
    var key = options.key === undefined ? -1 : options.key
    var c0 = options.clip || { x: 0, y: 0, width: this.width, height: this.height }
    var left = Math.max(0, c0.x)
    var top = Math.max(0, c0.y)
    var right = Math.min(this.width, c0.x + c0.width)
    var bottom = Math.min(this.height, c0.y + c0.height)
    var sp = src.pixels
    var dp = this.pixels
    for (var y = 0; y < h; y++) {
      var ty = dy + y
      var fy = sy + y
      if (ty < top || ty >= bottom || fy < 0 || fy >= src.height) continue
      for (var x = 0; x < w; x++) {
        var tx = dx + x
        var fx = sx + w - 1 - x
        if (tx < left || tx >= right || fx < 0 || fx >= src.width) continue
        var i = fy * src.width + fx
        var c = sp[i]
        if (c >= 0 && c !== key && (!mask || mask[i])) dp[ty * this.width + tx] = map ? map[c] : c
      }
    }
  }

  /**
   * A picture whose pixels are palette numbers written as grey levels (as a game's tools export pictures for an
   * indexed renderer: grey = number * `scale`), and transparent where its alpha is under 128. Unlike `fromImage`
   * it needs no palette, and two entries of the same colour stay apart.
   * @param {HTMLImageElement|HTMLCanvasElement} image
   * @param {object} options
   * @param {integer} options.scale Grey levels a number (default 8: 32 numbers in 0-248)
   * @param {function} options.createCanvas `createCanvas(width, height)` (default a DOM canvas)
   * @returns {IndexedSurface} A transparent surface
   * @param {boolean} options.transparent Whether the surface is transparent where the alpha is under 128 (default
   *   true); false gives an opaque surface of every pixel's number
   */
  static fromNumbers (image, options = {}) {
    var scale = options.scale || 8
    var width = image.width
    var height = image.height
    var canvas = options.createCanvas ? options.createCanvas(width, height) : document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    var context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    var d = context.getImageData(0, 0, width, height).data
    var transparent = options.transparent !== false
    var surface = new IndexedSurface({ width, height, transparent })
    var p = surface.pixels
    for (var j = 0; j < p.length; j++) {
      if (!transparent || d[j * 4 + 3] >= 128) p[j] = Math.round(d[j * 4] / scale)
    }
    return surface
  }

  /**
   * Write this surface's colours into RGBA pixels, such as an ImageData's `data`. Transparent pixels are
   * left as they were, so several surfaces can be written in turn.
   * @param {Palette} palette
   * @param {Uint8ClampedArray|Uint8Array} rgba Four values per pixel, the same size as this surface
   * @param {integer} from First row (optional, default 0)
   * @param {integer} to The row after the last (optional, default the height): rows outside are left as they were,
   * so ranges of rows can be shown through different palettes
   */
  toRGBA (palette, rgba, from = 0, to = this.height) {
    var p = this.pixels
    var colors = palette.colors
    var end = Math.min(to, this.height) * this.width
    for (var i = Math.max(0, from) * this.width, o = i * 4; i < end; i++, o += 4) {
      var c = p[i]
      if (c < 0) continue
      c *= 3
      rgba[o] = colors[c]
      rgba[o + 1] = colors[c + 1]
      rgba[o + 2] = colors[c + 2]
      rgba[o + 3] = 255
    }
  }

  /**
   * Write this surface's colours into part of a larger RGBA image, clipped to it, skipping transparent
   * pixels. Used to lay a small surface, such as a cursor, over a frame being shown.
   * @param {Palette} palette
   * @param {Uint8ClampedArray|Uint8Array} rgba Four values per pixel
   * @param {integer} width Width of the RGBA image
   * @param {integer} height Height of the RGBA image
   * @param {integer} x Where this surface's top left goes
   * @param {integer} y
   */
  toRGBAAt (palette, rgba, width, height, x, y) {
    var colors = palette.colors
    for (var row = 0; row < this.height; row++) {
      var ty = y + row
      if (ty < 0 || ty >= height) continue
      for (var col = 0; col < this.width; col++) {
        var tx = x + col
        if (tx < 0 || tx >= width) continue
        var c = this.pixels[row * this.width + col]
        if (c < 0) continue
        var o = (ty * width + tx) * 4
        c *= 3
        rgba[o] = colors[c]
        rgba[o + 1] = colors[c + 1]
        rgba[o + 2] = colors[c + 2]
        rgba[o + 3] = 255
      }
    }
  }
}

export default IndexedSurface
