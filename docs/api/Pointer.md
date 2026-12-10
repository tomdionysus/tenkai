# Pointer

`lib/Pointer.ts`

The mouse, a pen or fingers on an element, told apart into what they mean: a click, a double click, a drag, a zoom.
A press that moves no further than a few pixels is a click; further, it is a drag from where it was pressed. The
wheel, a trackpad's scroll and pinch, and two fingers on a screen all zoom, as a factor towards a point, so a
trackpad's many small turns come to the same as a wheel's few large ones. [MouseLook](MouseLook.md) is the mouse of
a first-person game instead.

```js
const pointer = new Pointer({
  element: canvas,
  click: (e) => select(e.x, e.y),
  doubleClick: (e) => open(e.x, e.y),
  dragStart: (e) => camera.grab(e.x, e.y),
  drag: (e) => camera.drag(e.x, e.y),
  dragEnd: () => camera.drop(),
  zoom: (e) => camera.zoom(e.factor, e.x, e.y)
})
```

Places are in CSS pixels from the element's top left. The element no longer scrolls or zooms the page, nor opens its
menu.

## Constructor options

| Option | Default | Meaning |
|--------|---------|---------|
| `element` | | What is pressed. |
| `slop` | 4 | How many pixels a press may move and still be a click; a finger has three times it. |
| `doubleClickTime` | 400 | How many milliseconds after a click another makes it double. |
| `wheelRate` | 0.0015 | How much of a zoom a pixel of the wheel is: a usual wheel's notch is about a sixth. |

And the handlers, each optional:

| Handler | Given | |
|---|---|---|
| `click`, `doubleClick` | `{ x, y, button }` | The first click of two is told at once, not held back to see if a second follows; the second is a `doubleClick` and not a `click`. `button` is 0 for the main one or a finger, 1 the middle, 2 the right |
| `dragStart`, `dragEnd` | `{ x, y, button }` | `dragStart` is at the place pressed. With fingers, the drag is by the middle of the first two, and `dragStart` is called again in the same drag as one joins or leaves |
| `drag` | `{ x, y, dx, dy, button }` | `dx`, `dy` since the last |
| `zoom` | `{ x, y, factor }` | What a distance is to be multiplied by: less than 1 is nearer |
| `move` | `{ x, y }` | It moved with nothing pressed |

## Methods and properties

| | |
|---|---|
| `dragging` | whether a drag is on |
| `attach()` / `detach()` | listen to the element (the constructor does) or stop |
