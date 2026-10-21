import { vi } from 'vitest'
export default class ContextMock2D {
  constructor () {
    vi.spyOn(this, 'save').mockImplementation(() => {})
    vi.spyOn(this, 'translate').mockImplementation(() => {})
    vi.spyOn(this, 'scale').mockImplementation(() => {})
    vi.spyOn(this, 'rotate').mockImplementation(() => {})
    vi.spyOn(this, 'drawImage').mockImplementation(() => {})
    vi.spyOn(this, 'restore').mockImplementation(() => {})
  }

  save () {}
  translate () {}
  scale () {}
  rotate () {}
  drawImage () {}
  restore () {}
}
