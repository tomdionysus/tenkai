import EasedPath from './EasedPath.ts'
import Ray from './Ray.ts'
import type { Point3 } from './types.ts'

/**
 * An OrbitCamera looks at a point in space from a distance, a yaw and a pitch, in perspective: the view of a 3D
 * scene a person moves about in. It glides to a place over a time, is dragged so that the point taken stays under
 * the mouse, zooms towards a point of the screen, and is turned about what it looks at. It is numbers only, as
 * {@link Camera} is: it gives a shader its matrix, and says where a point of the world is on the screen and what is
 * under a point of the screen. It has no clock: `step(dt)` moves it.
 *
 * The world is right-handed with y up. At yaw 0 and pitch 0 the camera is on the z side of its target looking along
 * -z, x to the right; yaw turns it towards x, pitch raises it. Angles are in radians, times in seconds, and places
 * on the screen in the units given to `resize` (CSS pixels, say), from the top left.
 *
 * @example
const camera = new OrbitCamera({ distance: 20, nearest: 2, farthest: 200 })
camera.resize(canvas.clientWidth, canvas.clientHeight)
camera.glide({ target: panel.centre, distance: 5 }, 1.2)
// each frame:
camera.step(dt)
gl.uniformMatrix4fv(viewProjection, false, camera.matrix())
 */
class OrbitCamera {
  /** The point looked at. */
  declare target: Point3
  /** How far from it the camera is. */
  declare distance: number
  declare yaw: number
  declare pitch: number
  /** The angle the view takes in from its top to its bottom. */
  declare fov: number
  declare near: number
  declare far: number
  declare nearest: number
  declare farthest: number
  declare lowest: number
  declare highest: number
  declare ease: number
  declare coast: number
  declare width: number
  declare height: number
  declare _glide: Glide | null
  /** The point of the world held under a point of the screen. */
  declare _held: Hold | null
  /** The zoom being eased to, and the point of the world it goes towards. */
  declare _zoom: Zoom | null
  declare _yawTo: number
  declare _pitchTo: number
  /** How fast the target goes by the drag, or coasts after it. */
  declare _speed: Point3
  /** How far the drag has moved the target since the last step. */
  declare _dragged: Point3

  /**
   * @param options
   * @param options.target The point looked at (default the origin)
   * @param options.distance How far from it (default 10)
   * @param options.yaw (default 0)
   * @param options.pitch (default 0)
   * @param options.fov The angle from the view's top to its bottom (default 45 degrees)
   * @param options.near The nearest depth drawn (default 0.1)
   * @param options.far The farthest (default 1000)
   * @param options.nearest The least distance from the target (default `near`)
   * @param options.farthest The greatest (default `far`)
   * @param options.lowest The least pitch (default just short of straight up from below)
   * @param options.highest The greatest (default just short of straight down)
   * @param options.ease How long a zoom or a turn takes to go most (63%) of its way (default 0.1; 0: at once)
   * @param options.coast Likewise how long the view goes on after a drag (default 0.25; 0: not at all)
   * @param options.width The view's size, as `resize` sets it (default 1 by 1)
   * @param options.height
   */
  constructor (options: OrbitCameraOptions = {}) {
    this.fov = options.fov ?? Math.PI / 4
    this.near = options.near ?? 0.1
    this.far = options.far ?? 1000
    this.nearest = options.nearest ?? this.near
    this.farthest = options.farthest ?? this.far
    this.lowest = options.lowest ?? -Math.PI / 2 + 0.01
    this.highest = options.highest ?? Math.PI / 2 - 0.01
    this.ease = options.ease ?? 0.1
    this.coast = options.coast ?? 0.25
    this.resize(options.width ?? 1, options.height ?? 1)
    this.target = { x: 0, y: 0, z: 0 }
    this.distance = 10
    this.yaw = 0
    this.pitch = 0
    this.snap({ target: options.target ?? this.target, distance: options.distance ?? 10, yaw: options.yaw ?? 0, pitch: options.pitch ?? 0 })
  }

  /** The view's size changed. A size of none is taken as 1, so the matrix stays good while the page is hidden. */
  resize (width: number, height: number): void {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
  }

  // Where it is

  /** The way the camera looks, its right and its up, each of length 1 (a panel with these faces it). */
  get axes (): CameraAxes {
    const sy = Math.sin(this.yaw)
    const cy = Math.cos(this.yaw)
    const sp = Math.sin(this.pitch)
    const cp = Math.cos(this.pitch)
    return {
      forward: { x: -sy * cp, y: -sp, z: -cy * cp },
      right: { x: cy, y: 0, z: -sy },
      up: { x: -sy * sp, y: cp, z: -cy * sp }
    }
  }

  /** Where the camera itself is. */
  get eye (): Point3 {
    return along(this.target, this.axes.forward, -this.distance)
  }

  /** Where it will come to rest, left alone. */
  get destination (): CameraPlace {
    if (this._glide) return { ...this._glide.to, target: { ...this._glide.to.target } }
    const at = { target: { ...this.target }, distance: this.distance, yaw: this._yawTo, pitch: this._pitchTo }
    if (this._zoom) {
      at.distance = this._zoom.distance
      at.target = between(this._zoom.towards, this.target, at.distance / this.distance)
    }
    if (!this._held) at.target = along(at.target, this._speed, this.coast)
    return at
  }

  /** Whether a step would move it, so that a page can leave a still view undrawn. */
  get moving (): boolean {
    return !!(this._glide || this._zoom) || this.yaw !== this._yawTo || this.pitch !== this._pitchTo ||
      this._speed.x !== 0 || this._speed.y !== 0 || this._speed.z !== 0
  }

  /**
   * The view and projection as one matrix, for `gl.uniformMatrix4fv(place, false, camera.matrix())`: a column after
   * another, to WebGL's clip space.
   * @param out The array to fill (default a new one)
   */
  matrix (out: Float32Array = new Float32Array(16)): Float32Array {
    const { forward: f, right: r, up: u } = this.axes
    const e = along(this.target, f, -this.distance)
    const tall = 1 / Math.tan(this.fov / 2)
    const wide = tall * this.height / this.width
    const deep = (this.far + this.near) / (this.far - this.near)
    const shift = -2 * this.far * this.near / (this.far - this.near)
    out.set([
      r.x * wide, u.x * tall, f.x * deep, f.x,
      r.y * wide, u.y * tall, f.y * deep, f.y,
      r.z * wide, u.z * tall, f.z * deep, f.z,
      -dot(r, e) * wide, -dot(u, e) * tall, -dot(f, e) * deep + shift, -dot(f, e)
    ])
    return out
  }

  /**
   * Where a point of the world is on the screen. Behind the camera (`depth` not above 0) there is no such place:
   * `visible` is false and `x`, `y` and `scale` are not to be used.
   */
  project (point: Point3): ScreenPlace {
    const { forward, right, up } = this.axes
    const from = minus(point, along(this.target, forward, -this.distance))
    const depth = dot(from, forward)
    const scale = this._scale(depth)
    const x = this.width / 2 + dot(from, right) * scale
    const y = this.height / 2 - dot(from, up) * scale
    const visible = depth >= this.near && depth <= this.far && x >= 0 && x <= this.width && y >= 0 && y <= this.height
    return { x, y, depth, scale, visible }
  }

  /** What is under a point of the screen: the ray from the camera through it. */
  ray (x: number, y: number): Ray {
    const { forward, right, up } = this.axes
    const scale = this._scale(1)
    const direction = along(along(forward, right, (x - this.width / 2) / scale), up, (this.height / 2 - y) / scale)
    return new Ray(this.eye, direction)
  }

  // Moving it

  /** Puts it somewhere at once, and stops it there. What is left out stays as it is. */
  snap (to: CameraGoal): void {
    const place = this._within({ target: this.target, distance: this.distance, yaw: this.yaw, pitch: this.pitch, ...to })
    this._put(place)
    this.stop()
  }

  /** Stops it where it is. */
  stop (): void {
    this._glide = null
    this._held = null
    this._settle()
    this._speed = { x: 0, y: 0, z: 0 }
  }

  /**
   * Glides somewhere, easing in and out. Asked again part way, or while it is dragged, zooming or turning, it goes
   * on from the speed it has. The yaw goes the short way round. What is left out goes where it was already going.
   * @param to
   * @param seconds How long it takes (0: at once)
   */
  glide (to: CameraGoal, seconds: number): void {
    const place = this._within({ ...this.destination, ...to })
    if (!(seconds > 0)) return this.snap(place)
    const turn = place.yaw - this.yaw
    place.yaw = this.yaw + turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI
    const [speed, push] = this._pace()
    const from = numbers(this)
    const paths = numbers(place).map((end, i) => new EasedPath({ from: from[i], to: end, time: seconds, speed: speed[i], push: push[i] }))
    this._held = null
    this._zoom = null
    this._glide = { paths, seconds, time: 0, to: place }
  }

  /**
   * Takes hold of the world at a point of the screen: `drag` then keeps what was there under the mouse. Ends a glide.
   * @param x
   * @param y
   * @param point The point of the world there, as where a ray meets a panel (default the one as deep as the target)
   */
  grab (x: number, y: number, point: Point3 = this._under(x, y, this.distance)): void {
    this._interrupt()
    this._held = { point: { ...point }, x, y }
    this._dragged = { x: 0, y: 0, z: 0 }
  }

  /** Drags what was taken to a point of the screen, the view moving in its own plane. Nothing if nothing is held. */
  drag (x: number, y: number): void {
    if (!this._held) return
    this._held.x = x
    this._held.y = y
    this._dragged = along(this._dragged, this._keep(this._held), 1)
  }

  /** Lets go: the view goes on a little at the speed it was dragged. */
  drop (): void {
    this._held = null
  }

  /**
   * Zooms towards a point of the screen, smoothly, what is there staying there. Calls add up, so a wheel's few large
   * turns and a trackpad's many small ones come to the same. Ends a glide.
   * @param factor What the distance is multiplied by: less than 1 is nearer
   * @param x (default the middle)
   * @param y
   * @param point The point of the world there, as for `grab`
   */
  zoom (factor: number, x = this.width / 2, y = this.height / 2, point: Point3 = this._under(x, y, this.distance)): void {
    this._interrupt()
    const distance = clamp((this._zoom ? this._zoom.distance : this.distance) * factor, this.nearest, this.farthest)
    this._zoom = { distance, towards: { ...point } }
  }

  /** Turns the camera about its target by so much, smoothly, within its pitch. Calls add up. Ends a glide. */
  turn (yaw: number, pitch: number): void {
    this._interrupt()
    this._yawTo += yaw
    this._pitchTo = clamp(this._pitchTo + pitch, this.lowest, this.highest)
  }

  /** One step of so many seconds. */
  step (dt: number): void {
    if (!(dt > 0)) return
    if (this._glide) return this._glideOn(this._glide, dt)

    const part = 1 - Math.exp(-dt / this.ease)
    this.yaw = towards(this.yaw, this._yawTo, part)
    this.pitch = towards(this.pitch, this._pitchTo, part)
    if (this._zoom) {
      const { distance, towards: point } = this._zoom
      const left = distance / this.distance
      const done = Math.abs(Math.log(left)) < 1e-5
      const by = done ? left : left ** part
      this.target = between(point, this.target, by)
      this.distance = done ? distance : this.distance * by
      if (done) this._zoom = null
    }

    if (this._held) {
      // How fast the hand goes, over the last few events: held still before letting go, it does not go on
      const part = 1 - Math.exp(-dt / 0.04)
      this._speed = between(this._speed, scaled(this._dragged, 1 / dt), part)
      this._dragged = { x: 0, y: 0, z: 0 }
      this._keep(this._held)
    } else {
      const kept = Math.exp(-dt / this.coast)
      this.target = along(this.target, this._speed, this.coast * (1 - kept))
      this._speed = scaled(this._speed, kept)
    }
    if (length(this._speed) < this.distance * 1e-5) this._speed = { x: 0, y: 0, z: 0 }
  }

  _glideOn (glide: Glide, dt: number): void {
    glide.time += dt
    if (glide.time >= glide.seconds) {
      this.snap(glide.to)
      return
    }
    const [x, y, z, distance, yaw, pitch] = glide.paths.map((path) => path.at(glide.time))
    this._put(this._within({ target: { x, y, z }, distance, yaw, pitch }))
  }

  /** How fast it goes, and how fast that changes, for each of its numbers: what a glide begins with. */
  _pace (): [number[], number[]] {
    const glide = this._glide
    if (glide) return [glide.paths.map((path) => path.speedAt(glide.time)), glide.paths.map((path) => path.pushAt(glide.time))]
    // With no ease a zoom or a turn has no speed: it is done in one step
    const rate = this.ease > 0 ? 1 / this.ease : 0
    const zooming = this._zoom ? Math.log(this._zoom.distance / this.distance) * rate : 0
    const target = this._zoom ? along(this._speed, minus(this.target, this._zoom.towards), zooming) : this._speed
    const speed = numbers({
      target,
      distance: this.distance * zooming,
      yaw: (this._yawTo - this.yaw) * rate,
      pitch: (this._pitchTo - this.pitch) * rate
    })
    return [speed, speed.map(() => 0)]
  }

  /** Ends a glide for the hand: it goes on a little from the speed it had, as after a drag, a zoom and a turn. */
  _interrupt (): void {
    if (!this._glide) return
    const [x, y, z, distance, yaw, pitch] = this._pace()[0]
    this._glide = null
    this._speed = { x, y, z }
    this._yawTo = this.yaw + yaw * this.ease
    this._pitchTo = clamp(this.pitch + pitch * this.ease, this.lowest, this.highest)
    const rest = clamp(this.distance * Math.exp(distance / this.distance * this.ease), this.nearest, this.farthest)
    this._zoom = { distance: rest, towards: { ...this.target } }
  }

  /** No zoom or turn left to do. */
  _settle (): void {
    this._zoom = null
    this._yawTo = this.yaw
    this._pitchTo = this.pitch
  }

  /** Moves the target so that what is held is under its point of the screen, and says how far that was. */
  _keep (held: Hold): Point3 {
    const { forward } = this.axes
    const depth = dot(minus(held.point, this.eye), forward)
    if (depth <= this.near) return { x: 0, y: 0, z: 0 }
    const by = minus(held.point, this._under(held.x, held.y, depth))
    this.target = along(this.target, by, 1)
    return by
  }

  /** The point of the world under a point of the screen, so deep. */
  _under (x: number, y: number, depth: number): Point3 {
    const { forward, right, up } = this.axes
    const scale = this._scale(depth)
    const middle = along(this.target, forward, depth - this.distance)
    return along(along(middle, right, (x - this.width / 2) / scale), up, (this.height / 2 - y) / scale)
  }

  /** How many of the screen's units one of the world's is, so deep. */
  _scale (depth: number): number {
    return this.height / (2 * Math.tan(this.fov / 2) * depth)
  }

  _put (place: CameraPlace): void {
    this.target = { ...place.target }
    this.distance = place.distance
    this.yaw = place.yaw
    this.pitch = place.pitch
  }

  _within (place: CameraPlace): CameraPlace {
    return {
      target: { ...place.target },
      distance: clamp(place.distance, this.nearest, this.farthest),
      yaw: place.yaw,
      pitch: clamp(place.pitch, this.lowest, this.highest)
    }
  }
}

function clamp (value: number, least: number, most: number): number {
  return Math.max(least, Math.min(most, value))
}

/** A part of the way from one number to another, and there once too near to tell. */
function towards (from: number, to: number, part: number): number {
  return Math.abs(to - from) < 1e-5 ? to : from + (to - from) * part
}

function dot (a: Point3, b: Point3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

function length (a: Point3): number {
  return Math.hypot(a.x, a.y, a.z)
}

function minus (a: Point3, b: Point3): Point3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

function scaled (a: Point3, by: number): Point3 {
  return { x: a.x * by, y: a.y * by, z: a.z * by }
}

/** From a point, so many times a way. */
function along (from: Point3, way: Point3, by: number): Point3 {
  return { x: from.x + way.x * by, y: from.y + way.y * by, z: from.z + way.z * by }
}

/** From one point, so much of the way to another. */
function between (from: Point3, to: Point3, part: number): Point3 {
  return along(from, minus(to, from), part)
}

/** A place's six numbers, in the order a glide keeps its paths. */
function numbers (place: CameraPlace): number[] {
  return [place.target.x, place.target.y, place.target.z, place.distance, place.yaw, place.pitch]
}

interface Glide {
  paths: EasedPath[]
  seconds: number
  time: number
  to: CameraPlace
}

interface Hold {
  point: Point3
  x: number
  y: number
}

interface Zoom {
  distance: number
  towards: Point3
}

/** Where an {@link OrbitCamera} is. */
export interface CameraPlace {
  target: Point3
  distance: number
  yaw: number
  pitch: number
}

/** Where an {@link OrbitCamera} is to go: any of its place. */
export type CameraGoal = Partial<CameraPlace>

/** The ways an {@link OrbitCamera} faces. */
export interface CameraAxes {
  forward: Point3
  right: Point3
  up: Point3
}

/** Where a point of the world is on the screen. */
export interface ScreenPlace {
  x: number
  y: number
  /** How far in front of the camera, along the way it looks; 0 or less is behind it. */
  depth: number
  /** How many of the screen's units one of the world's is there, to size what is put over it. */
  scale: number
  /** Whether it is within the view and its near and far. */
  visible: boolean
}

/** The options of an {@link OrbitCamera}. */
export interface OrbitCameraOptions extends CameraGoal {
  fov?: number
  near?: number
  far?: number
  nearest?: number
  farthest?: number
  lowest?: number
  highest?: number
  ease?: number
  coast?: number
  width?: number
  height?: number
}

export default OrbitCamera
