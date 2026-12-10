# Ray

`lib/Ray.ts`

A half line in space: what is under a point of the screen, from [OrbitCamera](OrbitCamera.md)'s `ray(x, y)`. It is
asked where it meets a flat panel, so a click can be told to be on one, and where on it.

```js
const ray = camera.ray(x, y)
const hits = panels.map((panel) => ({ panel, hit: ray.panel(panel) })).filter((h) => h.hit)
hits.sort((a, b) => a.hit.distance - b.hit.distance)   // the nearest first
```

| Member | |
|---|---|
| `new Ray(origin, direction)` | from a point, a way (made 1 long) |
| `at(distance)` | the point so far along it |
| `panel({ centre, across, up, halfWidth, halfHeight })` | `{ distance, point, u, v }` where it meets the panel, from either side, `u` and `v` being how far from the centre along `across` and `up`; null if it misses. The two axes are of length 1 and square to each other |
| `origin`, `direction` | |
