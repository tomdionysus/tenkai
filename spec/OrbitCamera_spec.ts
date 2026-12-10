import { describe, it, expect } from 'vitest'
import OrbitCamera from '../lib/OrbitCamera.ts'
import type { OrbitCameraOptions } from '../lib/OrbitCamera.ts'
import type { Point3 } from '../lib/types.ts'

describe('OrbitCamera', () => {
  const make = (options: OrbitCameraOptions = {}) =>
    new OrbitCamera({ target: { x: 1, y: 2, z: 3 }, distance: 10, yaw: 0.5, pitch: 0.3, nearest: 2, farthest: 50, width: 800, height: 600, ...options })
  const same = (a: Point3, b: Point3, digits = 6) => {
    expect(a.x).toBeCloseTo(b.x, digits)
    expect(a.y).toBeCloseTo(b.y, digits)
    expect(a.z).toBeCloseTo(b.z, digits)
  }
  const state = (c: OrbitCamera) => [c.target.x, c.target.y, c.target.z, c.distance, c.yaw, c.pitch]
  const run = (c: OrbitCamera, seconds: number, dt = 1 / 60) => { for (let t = 0; t < seconds - 1e-9; t += dt) c.step(dt) }
  /** The speeds of its six numbers, from a step too small to change them much. */
  const speeds = (c: OrbitCamera, dt = 1e-5) => {
    const before = state(c)
    c.step(dt)
    return state(c).map((v, i) => (v - before[i]) / dt)
  }

  it('should look from the z side, yaw turning it to x and pitch raising it', () => {
    const origin = { x: 0, y: 0, z: 0 }
    same(make({ target: origin, yaw: 0, pitch: 0 }).eye, { x: 0, y: 0, z: 10 })
    same(make({ target: origin, yaw: Math.PI / 2, pitch: 0 }).eye, { x: 10, y: 0, z: 0 })
    expect(make({ target: origin, yaw: 0, pitch: 1 }).eye.y).toBeCloseTo(10 * Math.sin(1))
  })

  it('should project a point as its matrix does, in any view', () => {
    const point = { x: 2, y: 1, z: 4 }
    for (const [width, height] of [[800, 600], [300, 900], [1920, 400]]) {
      const camera = make({ width, height })
      const m = camera.matrix(new Float32Array(16))
      const clip = [0, 1, 2, 3].map((row) => m[row] * point.x + m[row + 4] * point.y + m[row + 8] * point.z + m[row + 12])
      const at = camera.project(point)
      expect(at.depth).toBeCloseTo(clip[3], 4)
      expect(at.x).toBeCloseTo((clip[0] / clip[3] + 1) / 2 * width, 2)
      expect(at.y).toBeCloseTo((1 - clip[1] / clip[3]) / 2 * height, 2)
    }
  })

  it('should draw from near to far', () => {
    const camera = make({ target: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, near: 1, far: 100 })
    const m = camera.matrix()
    const deep = (z: number) => (m[10] * z + m[14]) / (m[11] * z + m[15])
    expect(deep(10 - 1)).toBeCloseTo(-1, 4)
    expect(deep(10 - 100)).toBeCloseTo(1, 4)
  })

  it('should put the target in the middle and say what is not seen', () => {
    const camera = make()
    expect(camera.project(camera.target)).toMatchObject({ depth: 10, visible: true })
    expect(camera.project(camera.target).x).toBeCloseTo(400)
    expect(camera.project(camera.target).y).toBeCloseTo(300)
    const behind = camera.project({ x: camera.eye.x * 3, y: camera.eye.y * 3, z: camera.eye.z * 3 })
    expect(behind.depth).toBeLessThan(0)
    expect(behind.visible).toBe(false)
    expect(camera.project(camera.ray(-20, 300).at(10)).visible).toBe(false)
  })

  it('should give the ray through a point of the screen', () => {
    const camera = make()
    for (const [x, y] of [[0, 0], [400, 300], [799, 10]]) {
      const at = camera.project(camera.ray(x, y).at(7))
      expect(at.x).toBeCloseTo(x)
      expect(at.y).toBeCloseTo(y)
    }
    const { right, up } = camera.axes
    expect(camera.ray(400, 300).panel({ centre: camera.target, across: right, up, halfWidth: 1, halfHeight: 1 })!.distance).toBeCloseTo(10)
  })

  it('should glide somewhere in the time given, at rest at both ends', () => {
    const camera = make()
    camera.glide({ target: { x: 5, y: 0, z: -4 }, distance: 20, yaw: 1, pitch: -0.2 }, 1)
    for (const v of speeds(camera)) expect(Math.abs(v)).toBeLessThan(0.01)
    run(camera, 1.1)
    expect(state(camera)).toEqual([5, 0, -4, 20, 1, -0.2])
    expect(camera.moving).toBe(false)
  })

  it('should take the same glide however it is stepped', () => {
    const a = make()
    const b = make()
    for (const c of [a, b]) c.glide({ distance: 30, yaw: 2 }, 1)
    run(a, 0.5, 0.1)
    run(b, 0.5, 0.005)
    state(a).forEach((v, i) => expect(v).toBeCloseTo(state(b)[i], 6))
  })

  it('should be sent elsewhere part way with no jump in place or speed', () => {
    const camera = make()
    camera.glide({ target: { x: 9, y: 9, z: 9 }, distance: 30, yaw: 1.5, pitch: -0.5 }, 1)
    run(camera, 0.4)
    const place = state(camera)
    const speed = speeds(camera)
    camera.glide({ target: { x: -9, y: 0, z: 0 }, distance: 5, yaw: -1 }, 1)
    state(camera).forEach((v, i) => expect(v).toBeCloseTo(place[i], 2))
    speeds(camera).forEach((v, i) => expect(v).toBeCloseTo(speed[i], 1))
    run(camera, 1.1)
    expect(state(camera)).toEqual([-9, 0, 0, 5, -1, -0.5])
  })

  it('should glide on from a zoom, a turn and a coast at the speed they have', () => {
    const camera = make()
    camera.grab(400, 300)
    for (let i = 1; i < 10; i++) { camera.drag(400 + i * 10, 300); camera.step(1 / 60) }
    camera.drop()
    camera.zoom(0.5, 100, 100)
    camera.turn(0.4, 0.2)
    const speed = speeds(camera)
    camera.glide({ distance: 10 }, 1)
    speeds(camera).forEach((v, i) => expect(v).toBeCloseTo(speed[i], 1))
  })

  it('should go to where it was already going in what a glide leaves out', () => {
    const camera = make()
    camera.glide({ target: { x: 9, y: 9, z: 9 }, distance: 30 }, 1)
    run(camera, 0.3)
    camera.glide({ yaw: 1 }, 1)
    run(camera, 1.1)
    expect(state(camera)).toEqual([9, 9, 9, 30, 1, 0.3])
  })

  it('should turn the short way round', () => {
    const camera = make({ yaw: 3 })
    camera.glide({ yaw: -3 }, 1)
    run(camera, 0.5)
    expect(camera.yaw).toBeGreaterThan(3)
    run(camera, 0.6)
    expect(camera.yaw).toBeCloseTo(2 * Math.PI - 3)
  })

  it('should be there at once with no time, and within its limits', () => {
    const camera = make({ lowest: 0, highest: 1 })
    camera.glide({ distance: 1000, pitch: 3 }, 0)
    expect(camera.distance).toBe(50)
    expect(camera.pitch).toBe(1)
    camera.snap({ distance: 0, pitch: -3 })
    expect(camera.distance).toBe(2)
    expect(camera.pitch).toBe(0)
  })

  it('should keep the point taken under the mouse, moving in its own plane', () => {
    const camera = make()
    const point = camera.ray(200, 150).at(6)
    const forward = camera.axes.forward
    const before = camera.target
    camera.grab(200, 150, point)
    for (const [x, y] of [[230, 170], [500, 420]]) {
      camera.drag(x, y)
      expect(camera.project(point).x).toBeCloseTo(x)
      expect(camera.project(point).y).toBeCloseTo(y)
      camera.step(1 / 60)
      expect(camera.project(point).x).toBeCloseTo(x)
    }
    const moved = { x: camera.target.x - before.x, y: camera.target.y - before.y, z: camera.target.z - before.z }
    expect(moved.x * forward.x + moved.y * forward.y + moved.z * forward.z).toBeCloseTo(0)
  })

  it('should keep it there through a zoom and a turn', () => {
    const camera = make()
    const point = camera.ray(200, 150).at(12)
    camera.grab(200, 150, point)
    camera.zoom(0.5, 600, 500)
    camera.turn(0.3, 0.1)
    run(camera, 0.2)
    expect(camera.project(point).x).toBeCloseTo(200)
    expect(camera.project(point).y).toBeCloseTo(150)
  })

  it('should go on a little after a drag, and come to rest where it said', () => {
    const camera = make()
    camera.grab(400, 300)
    for (let i = 1; i <= 10; i++) { camera.drag(400 + i * 8, 300); camera.step(1 / 60) }
    camera.drop()
    const from = camera.project({ x: 1, y: 2, z: 3 }).x
    const rest = camera.destination
    expect(camera.moving).toBe(true)
    run(camera, 5)
    expect(camera.project({ x: 1, y: 2, z: 3 }).x).toBeGreaterThan(from + 20)
    same(camera.target, rest.target, 2)
    expect(camera.moving).toBe(false)
  })

  it('should not go on after a drag held still before it was let go', () => {
    const camera = make()
    camera.grab(400, 300)
    for (let i = 1; i <= 10; i++) { camera.drag(400 + i * 8, 300); camera.step(1 / 60) }
    run(camera, 0.7)
    camera.drop()
    const { target } = camera
    run(camera, 2)
    same(camera.target, target, 3)
  })

  it('should do nothing for a drag with nothing held', () => {
    const camera = make()
    const before = state(camera)
    camera.drag(10, 10)
    expect(state(camera)).toEqual(before)
  })

  it('should zoom towards a point of the screen, smoothly', () => {
    const camera = make()
    const point = camera.ray(650, 120).at(8)
    camera.zoom(0.5, 650, 120, point)
    expect(camera.distance).toBe(10)
    let last = camera.distance
    for (let i = 0; i < 60; i++) {
      camera.step(1 / 30)
      expect(camera.distance).toBeLessThanOrEqual(last)
      expect(camera.project(point).x).toBeCloseTo(650, 3)
      expect(camera.project(point).y).toBeCloseTo(120, 3)
      last = camera.distance
    }
    expect(camera.distance).toBe(5)
    expect(camera.moving).toBe(false)
  })

  it('should come to the same by many small zooms as by one large', () => {
    const one = make()
    const many = make()
    one.zoom(0.5)
    for (let i = 0; i < 50; i++) { many.zoom(0.5 ** (1 / 50)); many.step(1 / 120) }
    run(one, 3)
    run(many, 3)
    expect(many.distance).toBeCloseTo(one.distance)
  })

  it('should zoom no nearer and no farther than its limits', () => {
    const camera = make()
    camera.zoom(0.001)
    run(camera, 3)
    expect(camera.distance).toBe(2)
    camera.zoom(1000)
    run(camera, 3)
    expect(camera.distance).toBe(50)
  })

  it('should turn about its target, smoothly, within its pitch', () => {
    const camera = make({ lowest: -0.5, highest: 1 })
    camera.turn(1, 9)
    expect(camera.yaw).toBe(0.5)
    run(camera, 3)
    expect(camera.yaw).toBeCloseTo(1.5)
    expect(camera.pitch).toBe(1)
    same(camera.target, { x: 1, y: 2, z: 3 })
    camera.turn(0, -9)
    run(camera, 3)
    expect(camera.pitch).toBe(-0.5)
  })

  it('should let the hand end a glide without a jump in speed', () => {
    for (const take of [(c: OrbitCamera) => c.turn(0, 0), (c: OrbitCamera) => c.zoom(1)]) {
      const camera = make()
      camera.glide({ target: { x: 9, y: 9, z: 9 }, distance: 30, yaw: 1.5, pitch: -0.5 }, 1)
      run(camera, 0.4)
      const speed = speeds(camera)
      take(camera)
      speeds(camera).slice(3).forEach((v, i) => expect(v).toBeCloseTo(speed[i + 3], 1))
      run(camera, 4)
      expect(camera.moving).toBe(false)
      expect(camera.distance).toBeLessThan(29)
    }
  })

  it('should do all at once with no ease and no coast', () => {
    const camera = new OrbitCamera({ distance: 10, ease: 0, coast: 0, width: 800, height: 600 })
    camera.turn(0.3, 0.2)
    camera.zoom(0.5)
    camera.step(1 / 60)
    expect(camera.yaw).toBeCloseTo(0.3, 9)
    expect(camera.pitch).toBeCloseTo(0.2, 9)
    expect(camera.distance).toBeCloseTo(5, 9)

    camera.grab(400, 300)
    camera.drag(460, 300)
    camera.step(1 / 60)
    camera.drop()
    const left = { ...camera.target }
    camera.step(1 / 60)
    camera.step(1 / 60)
    expect(camera.target).toEqual(left)
    expect(camera.moving).toBe(false)
  })

  it('should glide with no ease, and after a glide broken off stay where it is', () => {
    const camera = new OrbitCamera({ distance: 10, ease: 0, coast: 0 })
    camera.turn(0.3, 0)
    camera.glide({ distance: 20 }, 1)
    for (let i = 0; i < 30; i++) camera.step(1 / 60)
    expect(camera.distance).toBeCloseTo(15, 6)
    const { yaw, distance } = camera
    camera.turn(0, 0)
    camera.step(1 / 60)
    camera.step(1 / 60)
    expect(camera.yaw).toBeCloseTo(yaw, 9)
    expect(camera.distance).toBeCloseTo(distance, 9)
    expect(camera.moving).toBe(false)
    camera.glide({ yaw: 1, distance: 20 }, 0)
    expect(camera.yaw).toBe(1)
    expect(camera.distance).toBe(20)
  })

  it('should stop where it is, and stand a step of no time and a view of no size', () => {
    const camera = make()
    camera.glide({ distance: 30 }, 1)
    run(camera, 0.3)
    camera.stop()
    const before = state(camera)
    run(camera, 1)
    camera.step(0)
    expect(state(camera)).toEqual(before)
    camera.resize(0, 0)
    expect([...camera.matrix()].every(Number.isFinite)).toBe(true)
  })
})
