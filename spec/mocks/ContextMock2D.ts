import { vi } from 'vitest'
// The calls of a 2D context that draw-order specs look at, each a stub
export default class ContextMock2D {
  constructor () {
    const self: ContextMock2D = this
    vi.spyOn(self, 'save').mockImplementation(() => {})
    vi.spyOn(self, 'translate').mockImplementation(() => {})
    vi.spyOn(self, 'scale').mockImplementation(() => {})
    vi.spyOn(self, 'rotate').mockImplementation(() => {})
    vi.spyOn(self, 'drawImage').mockImplementation(() => {})
    vi.spyOn(self, 'restore').mockImplementation(() => {})
  }

  save (..._args: unknown[]): void {}
  translate (..._args: unknown[]): void {}
  scale (..._args: unknown[]): void {}
  rotate (..._args: unknown[]): void {}
  drawImage (..._args: unknown[]): void {}
  restore (..._args: unknown[]): void {}
}
