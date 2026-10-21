# Container

`lib/Container.ts`. Extends `EventTarget`.

The base of [GameEngine](GameEngine.md), [Scene](Scene.md) and [Entity](Entity.md): a node of the game's tree,
with a place, named child scenes and entities, and events.

```js
const hud = game.addScene('hud', new Scene({ z: 10 }))
hud.addEntity('lives', new Entity({ sheet: icons, x: 8, y: 8 }))
game.addEventListener('mousedown', (event) => hud.getEntity('lives').play('blink'))
```

## Options and properties

| Option | Default | |
|---|---|---|
| `x`, `y` | 0 | Position relative to the parent. |
| `z` | 0 | Drawing order among the parent's children. |
| `scale` | 1 | Scale for it and everything in it. |
| `rotate` | 0 | Rotation in radians for it and everything in it. |
| `visible` | `true` | Whether it and its children are drawn. |
| `parent` | `null` | The container it is in; set by `addScene` and `addEntity`. |

## Events

Events are `CustomEvent`s. What one carries is in `event.detail`, and the container that sent it is
`event.target`. [GameEngine](GameEngine.md) lists the engine's own.

### `addEventListener(type, listener, options)`, `removeEventListener(type, listener, options)`

As `EventTarget`'s.

### `emit(type, detail)`

Sends a `CustomEvent` of `type` with `detail`. It is dispatched on the next turn of the event loop, so the
listeners run after the code that caused the event has finished.

### `hasListeners(type)`

Whether anything listens for `type`.

## Scenes

### `addScene(name, scene)`

Adds a scene under `name`, sets its `name` and `parent`, and returns it. If the scene already belongs to
another container, it is removed from there first. A scene already stored under the same name is
replaced.

### `removeScene(name)`

Removes the named scene.

### `getScene(name)`

Returns the named scene. Throws an `Error`, `Scene not found: <name>`, if there is none.

### `drawScenes(context, z)`

Draws the scenes in ascending z order. With `z`, it draws only the scenes at that z; `TiledScene` uses
this to place scenes between its layers. Scenes with equal `z` are drawn in the order they were added.

### `getScenesAtLayer(z)`

The scenes whose `z` equals `z`, as an array.

### `sortScenesZ()`

Rebuilds the draw order. This happens automatically when scenes are added or removed. Call it yourself
after changing a scene's `z`.

### `animateScenes(ms)`

Advances the animations in every scene by `ms` milliseconds of game time.

## Entities

### `addEntity(name, entity)`

Adds an entity under `name`, sets its `name` and `parent`, and returns it. If the entity already belongs
to another container, it is removed from there first. An entity already stored under the same name is
replaced, so use a unique name for each one; a counter works well.

### `removeEntity(name)`

Removes the named entity.

### `getEntity(name)`

Returns the named entity. Throws an `Error`, `Entity not found: <name>`, if there is none.

### `sortedEntities()`

The entities in drawing order:

- Normally, by ascending `z`.
- If the container's `perspectiveMode` is `Container.PERSPECTIVE_DEPTH`, by where they stand (`y`, plus a
  `sortOffset` if the entity has one), then by `elevation`. Entities lower on the screen are drawn in front.

Entities that tie keep the order they were added in. The list is sorted on every call.

### `drawEntities(context)`

Draws the entities in that order.

### `animateEntities(ms)`

Advances every entity's animation by `ms` milliseconds of game time.

## Perspective

- `Container.PERSPECTIVE_OVERHEAD` (1): entities are drawn in order of `z`.
- `Container.PERSPECTIVE_DEPTH` (2): entities are drawn by where they stand. Subclasses such as `Scene` and
  `TiledScene` have the same constants.
