# Tile Maps

How to make a world of tiles: drawn in the [Tiled editor](https://www.mapeditor.org) or written in code, walked about
in, scrolled, clicked on and changed.

| Class | Job |
|-------|-----|
| [TiledMap](api/TiledMap.md) | Reads a map saved by the editor. |
| [TiledScene](api/TiledScene.md) | Draws a map, flat or in depth, and says what is solid. |
| [Sheet](api/Sheet.md) | The tiles' picture, and what each tile is. |
| [Camera](api/Camera.md) | The scroll that follows the player. |
| [Autotile](api/Autotile.md) | Chooses edge and corner tiles by their neighbours. |
| [Minimap](api/Minimap.md) | A small picture of the whole. |

For a world seen from a corner, see [IsometricScene](api/IsometricScene.md) instead.

## In the editor

1. Make an orthogonal map of a fixed size, with CSV as its Tile Layer Format.
2. Embed the tileset in the map. A tileset in a file of its own can be used too: see [TiledMap](api/TiledMap.md).
3. In the tileset, give the tiles that block the way a custom property `solid`, of type bool, set to true.
4. Add an object layer, and on it a point named `start`.
5. Save the map as JSON: `level1.tmj`.

## A whole game

The player walks about the map, stopped by what is solid, with the view following:

```js
import { GameEngine, TiledMap, TiledScene, Camera, Entity } from 'tenkai'

class Walk extends GameEngine {
  constructor (options) {
    super(Object.assign({
      keys: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] }
    }, options))
    this.addAsset('tiles.png', 'maps/tiles.png')   // under the name the tileset gives it
    this.addAsset('hero', 'assets/hero.png')
  }

  async init () {
    const level = await (await fetch('maps/level1.tmj')).json()
    const map = new TiledMap(level, { image: (file) => this.getAsset(file) })
    this.room = this.addScene('room', new TiledScene({ sheet: map.sheet, layers: map.layers, size: map.size }))

    // The hero's picture is 24 x 32, and its place is where the feet are
    const start = map.objects.find((o) => o.name === 'start')
    this.hero = this.room.addEntity('hero', new Entity({
      image: this.getAsset('hero'), anchor: [12, 32], x: start.x, y: start.y
    }))

    this.camera = new Camera({
      width: level.width * level.tilewidth,
      height: level.height * level.tileheight,
      viewWidth: this.width,
      viewHeight: this.height
    })
  }

  // Across and down apart, so that a wall met at a slant is slid along
  walk (dx, dy) {
    const { x, y } = this.hero
    const free = (x, y) => !this.room.solidsIn([x - 8, y - 12, x + 8, y]).length
    if (free(x + dx, y)) this.hero.x += dx
    if (free(this.hero.x, y + dy)) this.hero.y += dy
  }

  update (dt) {
    const step = 160 * dt
    this.walk(this.input.axis('left', 'right') * step, this.input.axis('up', 'down') * step)
    this.camera.follow(this.hero)
    this.room.x = -Math.round(this.camera.x)
    this.room.y = -Math.round(this.camera.y)
  }
}

new Walk({ targetId: 'game' }).start()
```

## What is solid

A cell is solid if any tile in it is. Say so in one of three ways:

- on the tile, as above: a wall is a wall wherever it is put;
- on a layer: give the layer the property `solid`, and every tile in it blocks. Hidden in the editor, it is a collision
  map that is not drawn;
- in the game, for a while: `room.setSolid(x, y, true)`, for a door that shuts, and `null` to leave it to the tiles.

The game asks in one of two ways. `isSolid(column, row)` suits a game that moves from cell to cell. `solidsIn(bounds)`
suits one that moves freely, as above: ask about a box round the feet and not the whole picture, so that a head may
pass in front of a wall.

Off the map is solid. Within it, a cell with no tile is open if the scene has a `size`, and solid if it has none.

A body that moves further in one step than a cell is wide can pass through a wall. Move it in shorter steps.

## Flat, or in depth

Drawn flat, which is the default, the layers go from the bottom up, with the entities over them all. To have a roof or
a tree top over the player, give the scene `perspectiveMode: TiledScene.PERSPECTIVE_DEPTH`, and the characters are
drawn among the upright tiles, by where each stands.

In depth, every tile is floor until it is said to be otherwise, with custom properties on the tile:

| Property | Type | For |
|----------|------|-----|
| `flat` | bool, false | something that stands on its own cell: a wall, a crate |
| `stand` | int | something whose foot is so many rows below: 1 for the upper half of a tree two cells high |
| `elevation` | int | something higher up, in pixels: a shelf, a chair's seat |

[TiledScene](api/TiledScene.md#drawing-in-depth-perspective_depth) has the rules.

## Clicking on a tile

The scene scrolls, so turn the mouse's place into its own first:

```js
const [column, row] = room.cellAt(...room.toLocal(game.mouseX, game.mouseY))
for (const { layer, tile } of room.tilesAt(column, row)) console.log(layer, tile)
```

## Things placed on the map

A map's objects are for the game to read: where the enemies begin, which door leads where. Give each a class in the
editor, and the custom properties it needs:

```js
for (const object of map.objects) {
  switch (object.type) {
    case 'enemy': this.addEnemy(object.x, object.y, object.properties.kind); break
    case 'door': this.addDoor(object, object.properties.to); break
  }
}
```

The `x` and `y` of a rectangle are its top left; of an object made from a tile, its bottom left, as in the editor.

## Changing the map

`room.setTile(layer, column, row, tile)` puts a tile there, and `null` takes it away: a wall blown up, a crop grown.
With a map from the editor the tile is the map's own number for it, as `[n, 0]` (see [TiledSheet](api/TiledSheet.md)).

```js
const walls = map.names.indexOf('walls')
room.setTile(walls, column, row, null)
```

For another level, read its map and assign `room.sheet`, `room.layers` and `room.size`, or make a new scene.

## Without the editor

For a map that is generated, or kept in the game's own format, describe the tiles in a [Sheet](api/Sheet.md) and give
the layers as lists of rows. Each cell is a tile's `[column, row]` in the picture, or `null`:

```js
const FLOOR = [0, 0]
const WALL = [1, 0]
const plan = ['#####', '#...#', '#####']

const room = new TiledScene({
  sheet: new Sheet({ image: game.getAsset('tiles.png'), tileWidth: 32, tileHeight: 32, tiles: { '1,0': { solid: true } } }),
  layers: [plan.map((row) => [...row].map((c) => c === '#' ? WALL : FLOOR))]
})
```
