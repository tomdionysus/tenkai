// The black around a full-screen picture made transparent: the original's screens are 320 x 200 pictures with
// black outside their frames, and in the remake's window the HUD's panels can sit under that black (src/Layout.js),
// so what lies outside a screen's frames must let them show. Only the black reachable from the picture's edges is
// cleared; the black inside the frames stays. 'flood' reaches any black joined to an edge; 'lines' only black seen
// from an edge in a straight line (along a row or a column), for a picture whose frames have gaps (text across a
// frame's line) through which a flood would get in.

import PixelRegions from '../../../tools/amiga/js/PixelRegions.js'

export class OutsideClear {
  /**
   * @param {object} options
   * @param {number} options.dark A channel at or below this counts as black (default 8)
   * @param {string} options.mode 'flood' or 'lines' (default 'flood')
   * @param {Document} options.document Where the scratch canvas of `image` is made
   */
  constructor ({ dark = 8, mode = 'flood', document }) {
    this.dark = dark
    this.mode = mode
    this.document = document
  }

  /**
   * RGBA pixels (an ImageData's data) with the black reachable from the edges made transparent, in place.
   * @param {Uint8ClampedArray} d
   * @param {number} width
   * @param {number} height
   */
  pixels (d, width, height) {
    const black = (i) => d[i * 4 + 3] > 0 && d[i * 4] <= this.dark && d[i * 4 + 1] <= this.dark && d[i * 4 + 2] <= this.dark
    if (this.mode === 'lines') return this.lines(d, width, height, black)
    const regions = new PixelRegions(width, height)
    const reached = regions.flood((i) => regions.edge(i), black)
    for (let i = 0; i < reached.length; i++) if (reached[i]) d[i * 4 + 3] = 0
    return d
  }

  // Along every row from both ends and every column from both ends, the black up to the first other pixel
  lines (d, width, height, black) {
    const clear = new Uint8Array(width * height)
    const run = (start, step, n) => {
      for (let k = 0, i = start; k < n && (clear[i] || black(i)); k++, i += step) clear[i] = 1
    }
    for (let y = 0; y < height; y++) {
      run(y * width, 1, width)
      run(y * width + width - 1, -1, width)
    }
    for (let x = 0; x < width; x++) {
      run(x, width, height)
      run((height - 1) * width + x, -width, height)
    }
    for (let i = 0; i < clear.length; i++) if (clear[i]) d[i * 4 + 3] = 0
    return d
  }

  /** A canvas of the picture with the black outside its frames transparent. */
  image (image) {
    const canvas = this.document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, canvas.width, canvas.height)
    this.pixels(data.data, canvas.width, canvas.height)
    context.putImageData(data, 0, 0)
    return canvas
  }
}
