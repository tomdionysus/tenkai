import { describe, it, expect } from 'vitest'
import { ViewCamera } from '../src/ViewCamera.js'

describe('ViewCamera', () => {
  const setUp = () => {
    const log = []
    const view = {
      y: 0,
      glide: (from, to, a, snap) => log.push(['glide', from.x, from.y, to.x, to.y, a, snap]),
      centerOn: (p, sx, sy, snap) => log.push(['centre', p.x, sx, sy, snap])
    }
    // The layout moves a camera of the original's by 10 across, and has its view at y 5
    const layout = { camera: (c) => ({ x: c.x + 10, y: c.y }), focusX: 160, focusY: 100, view: { y: 5 } }
    const camera = new ViewCamera({ view, layout, scale: () => 3 })
    return { camera, view, log }
  }

  it('should follow the character on the device-pixel grid', () => {
    const { camera, view, log } = setUp()
    camera.update(0.5, null, null, { x: 7 })
    expect(log).toEqual([['centre', 7, 160, 100, 1 / 3]])
    expect(view.y).toEqual(5)
  })

  it('should glide the outside camera from the last tick\'s scroll, or from itself before any tick', () => {
    const { camera, log } = setUp()
    camera.update(0.25, { x: 100, y: 50 }, null, null)
    expect(log[0]).toEqual(['glide', 110, 50, 110, 50, 0.25, 1 / 3])
    camera.tick({ x: 100, y: 50 }, null)
    camera.update(0.25, { x: 108, y: 50 }, null, null)
    expect(log[1]).toEqual(['glide', 110, 50, 118, 50, 0.25, 1 / 3])
  })

  it('should glide the View Droid camera between its ticks', () => {
    const { camera, log } = setUp()
    camera.tick(null, { x: 20, y: 30 })
    camera.update(0.5, null, { x: 24, y: 30 }, null)
    expect(log[0]).toEqual(['glide', 30, 30, 34, 30, 0.5, 1 / 3])
  })

  it('should shake the view up and down for a few frames', () => {
    const { camera, view } = setUp()
    camera.shake(3)
    camera.update(0, null, null, { x: 0 })
    expect(view.y).toEqual(7)
    camera.update(0, null, null, { x: 0 })
    expect(view.y).toEqual(3)
    camera.update(0, null, null, { x: 0 })
    expect(view.y).toEqual(7)
    camera.update(0, null, null, { x: 0 })
    expect(view.y).toEqual(5)
  })
})
