// What the browser specs share: pictures made of plain colours, pixels read back, and a game's place on the page

export const RED = [255, 0, 0, 255]
export const GREEN = [0, 255, 0, 255]
export const BLUE = [0, 0, 255, 255]
export const WHITE = [255, 255, 255, 255]
export const BLACK = [0, 0, 0, 255]
export const CLEAR = [0, 0, 0, 0]

export const css = (colour: number[]): string => 'rgb(' + colour.slice(0, 3).join(' ') + ' / ' + colour[3] / 255 + ')'

export const blank = (width: number, height: number): { canvas: HTMLCanvasElement, context: CanvasRenderingContext2D } => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true })! }
}

/** A picture of rows of square blocks, each of one colour. */
export const blocks = (rows: number[][][], size = 1): HTMLCanvasElement => {
  const { canvas, context } = blank(rows[0].length * size, rows.length * size)
  rows.forEach((row, y) => row.forEach((colour, x) => {
    context.fillStyle = css(colour)
    context.fillRect(x * size, y * size, size, size)
  }))
  return canvas
}

/** The colour at a place in a canvas, in the canvas's own pixels. */
export const pixel = (canvas: HTMLCanvasElement, x: number, y: number): number[] => {
  const copy = blank(1, 1)
  copy.context.drawImage(canvas, -x, -y)
  return [...copy.context.getImageData(0, 0, 1, 1).data]
}

/** An element for a game to take the place of. */
export const place = (width: number, height: number): string => {
  const element = document.createElement('div')
  element.id = 'game'
  element.setAttribute('width', String(width))
  element.setAttribute('height', String(height))
  document.body.replaceChildren(element)
  document.body.style.margin = '0'
  return element.id
}

/** The URL of a tone, a WAV file of 16 bits at 8 kHz. */
export const tone = (seconds: number): string => {
  const count = Math.round(8000 * seconds)
  const view = new DataView(new ArrayBuffer(44 + count * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + count * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 8000, true)
  view.setUint32(28, 16000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, count * 2, true)
  for (let i = 0; i < count; i++) view.setInt16(44 + i * 2, Math.sin(i / 3) * 8000, true)
  return URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }))
}

/** Waits for so many frames to have been drawn. */
export const frames = async (count = 2): Promise<void> => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
}
