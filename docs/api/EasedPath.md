# EasedPath

`lib/EasedPath.ts`

A number's way to another over a time: it begins at the speed it is given and ends at rest, the speed itself
changing without a jump. So a thing already moving can be sent elsewhere part way and it does not show.
[OrbitCamera](OrbitCamera.md) glides by them.

```js
let path = new EasedPath({ from: 0, to: 10, time: 2 })
// part way, at t, it is to go to 4 instead:
path = new EasedPath({ from: path.at(t), speed: path.speedAt(t), push: path.pushAt(t), to: 4, time: 2 })
```

| Member | |
|---|---|
| `new EasedPath({ from, to, time, speed, push })` | `time` is above 0, in any unit; `speed` and how fast it changes, `push`, at the beginning (default 0) are in the same |
| `at(time)` | where it is (at the end once the time is over) |
| `speedAt(time)`, `pushAt(time)` | how fast it goes, and how fast that changes |

Sent back against a high speed, or with little time, it goes past its end and returns.
