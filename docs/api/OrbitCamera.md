# OrbitCamera

`lib/OrbitCamera.ts`

The view of a 3D scene a person moves about in: it looks at a point from a distance, a yaw and a pitch, in
perspective. It glides to a place over a time, is dragged so that the point taken stays under the mouse, zooms
towards a point of the screen, and is turned about what it looks at. It is numbers only, as [Camera](Camera.md) is,
and has no clock: `step(dt)` moves it, the same however the time is divided.

```js
import { OrbitCamera, Pointer } from 'tenkai'

const camera = new OrbitCamera({ distance: 20, nearest: 2, farthest: 200, lowest: -0.2, highest: 1.2 })
camera.resize(canvas.clientWidth, canvas.clientHeight)          // CSS pixels, as Pointer gives; again as it changes

const pointer = new Pointer({
  element: canvas,
  dragStart: (e) => { if (e.button === 0) camera.grab(e.x, e.y) },
  drag: (e) => e.button === 0 ? camera.drag(e.x, e.y) : camera.turn(-e.dx * 0.005, e.dy * 0.005),
  dragEnd: () => camera.drop(),
  zoom: (e) => camera.zoom(e.factor, e.x, e.y),
  doubleClick: (e) => {
    const panel = panels.find((p) => camera.ray(e.x, e.y).panel(p))
    if (panel) camera.glide({ target: panel.centre, distance: 5 }, 1.2)
  }
})

// each frame, dt in seconds:
camera.step(dt)
gl.uniformMatrix4fv(viewProjection, false, camera.matrix(matrix))
const at = camera.project(panel.centre)                         // a label over the scene
label.hidden = !at.visible
label.style.transform = `translate(${at.x}px, ${at.y}px) scale(${at.scale / 100})`
```

The world is right-handed with y up. At yaw 0 and pitch 0 the camera is on the z side of its target looking along
-z, x to the right; yaw turns it towards x, pitch raises it. Angles are in radians and times in seconds. Places on
the screen are in the units given to `resize`, from the top left.

## Constructor options

| Option | Default | Meaning |
|--------|---------|---------|
| `target`, `distance`, `yaw`, `pitch` | the origin, 10, 0, 0 | Where it is at first. |
| `fov` | 45 degrees | The angle the view takes in from its top to its bottom. |
| `near`, `far` | 0.1, 1000 | The depths drawn. |
| `nearest`, `farthest` | `near`, `far` | The limits of `distance`. |
| `lowest`, `highest` | just short of straight up and straight down | The limits of `pitch`. |
| `ease` | 0.1 | How long a zoom or a turn takes to go most (63%) of its way. 0: at once. |
| `coast` | 0.25 | Likewise how long the view goes on after a drag. 0: it stops where it is let go. |
| `width`, `height` | 1, 1 | The view's size, as `resize` sets it. |

Every smoothing can be switched off: `ease: 0` for the zoom and the turn, `coast: 0` for the drag, and a time of 0
for a glide. `ease` and `coast` can also be set on the camera at any time.

## Moving it

| Method | |
|---|---|
| `step(dt)` | one step of so many seconds |
| `glide({ target, distance, yaw, pitch }, seconds)` | goes there, easing in and out. Asked again part way, or during a drag, a zoom or a turn, it goes on from the speed it has. The yaw goes the short way round; what is left out goes where it was already going |
| `snap({ target, distance, yaw, pitch })` | puts it there at once; what is left out stays |
| `grab(x, y, point)`, `drag(x, y)`, `drop()` | takes hold of the world, moves it in the view's plane with the point taken kept under the mouse, lets go and coasts. `point` is the point of the world there, as where a [Ray](Ray.md) meets a panel; without it, the one as deep as the target |
| `zoom(factor, x, y, point)` | multiplies the distance (less than 1 is nearer), smoothly, what is at (x, y) staying there; calls add up. Without a place, the middle |
| `turn(yaw, pitch)` | turns it about its target by so much, smoothly; calls add up |
| `stop()` | stops it where it is |
| `resize(width, height)` | the view's size changed |

`grab`, `zoom` and `turn` end a glide, easing out of it. A glide ends a drag: `drag` then does nothing until the
next `grab`.

## Reading it

| Member | |
|---|---|
| `matrix(out)` | view and projection as one matrix for `uniformMatrix4fv`, in `out` or a new `Float32Array` |
| `project(point)` | `{ x, y, depth, scale, visible }`: where a point of the world is on the screen, how deep, how many of the screen's units one of the world's is there, and whether it is in view. With `depth` 0 or less it is behind the camera, and the rest is not to be used |
| `ray(x, y)` | the [Ray](Ray.md) through a point of the screen |
| `target`, `distance`, `yaw`, `pitch` | where it is |
| `eye`, `axes` | where the camera itself is, and its `{ forward, right, up }` (a panel with the last two faces it) |
| `destination` | where it will come to rest, left alone |
| `moving` | whether a step would move it: a still view need not be drawn again |
