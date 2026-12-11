# TiledMap

`lib/TiledMap.ts`

The guide: [Tile maps](../tile-maps.md).

Reads a map made in the [Tiled editor](https://www.mapeditor.org), saved as JSON (`.tmj` or `.json`), into what a
[TiledScene](TiledScene.md) shows and the objects a game places itself.

```js
game.addAsset('dungeon.png', 'maps/dungeon.png')   // under the name the tileset gives it
const level = await (await fetch('maps/level1.tmj')).json()

// Once the pictures are loaded, such as in the engine's `init`:
const map = new TiledMap(level, { image: (file) => game.getAsset(file) })
const room = new TiledScene({ sheet: map.sheet, layers: map.layers, size: map.size })
const start = map.objects.find((o) => o.name === 'start')
```

## Constructor: `new TiledMap(data, options)`

`data` is the map's JSON, already parsed.

| Option | Meaning |
|--------|---------|
| `image(file)` | The picture, or an `Asset`, for an image file, named as the tileset names it. Required. |
| `tilesets` | For tilesets kept in files of their own, their JSON by the file name in the map: `{ 'dungeon.tsj': dungeon }`. A tileset in Tiled's XML (`.tsx`) must be exported as JSON; give it under the name that the map has. |

## What it gives

| Property | |
|---|---|
| `size` | the map's `[columns, rows]` |
| `sheet` | a [TiledSheet](TiledSheet.md) of all the tilesets |
| `layers` | the tile layers, for `TiledScene`, each keyed by its place from the bottom among all the map's layers |
| `names` | every layer's name, by the same place: `names.indexOf('roof')` is the roof's `z` |
| `objects` | the objects of every object layer (see below) |
| `properties` | the map's custom properties |

Groups are not layers of their own: those in them take their place. Object and image layers have a place too, so a child
scene given that `z` is drawn where the editor shows the layer.

## What the tiles are

The custom properties of a tile, set in the tileset editor, are its description in the sheet
(see [Sheet](Sheet.md)): `solid`, and for depth drawing `flat`, `elevation` and `stand`, and any of the game's own. Its
class is `type`.

The custom properties of a layer, and of the groups it is in, are said of every tile in it, over the tile's own. A layer
with `solid` set is all walls. One that is hidden in the editor is not drawn, but its tiles are there for `tilesAt` and
`isSolid`, so a hidden layer with `solid` is a collision map.

Give the scene the map's `size`: without it, a cell with no tile is solid.

## Objects

Each is `{ id, name, type, layer, x, y, width, height, rotate, visible, ellipse, polygon, polyline, text, tile,
properties }`. `type` is its class; `x` and `y` are in the map's pixels, moved with its layer; `rotate` is in radians.
`polygon` and `polyline` are lists of `[x, y]` from its place, and, like `text` and `tile`, `null` for an object that is
not one. The place of a `tile` object is its bottom left, as in the editor; of the others, the top left.

## What it does not read

It throws an error for a map that is not orthogonal, an infinite map, a compressed layer (choose CSV or uncompressed
Base64 as the Tile Layer Format), a tileset that was not given, and an object made from a template.

These it leaves out without an error: image layers, animated tiles (the first frame shows), collision shapes drawn on
tiles, and a tile layer's offset, opacity, tint and parallax.
