# TiledSheet

`lib/TiledSheet.ts`

A [Sheet](Sheet.md) over all the tilesets of a map from the Tiled editor. A [TiledMap](TiledMap.md) makes it, and a
[TiledScene](TiledScene.md) draws with it; most games need no more of it than that.

Its tile is `[n, how]`: the map's number for the tile (the tileset's `firstgid` and the tile's place in it), and how it is
placed, a sum of:

| | |
|---|---|
| `TiledSheet.DIAGONAL` | 1: flipped about the diagonal from its top left, before the other flips |
| `TiledSheet.VERTICAL` | 2: flipped top to bottom |
| `TiledSheet.HORIZONTAL` | 4: flipped left to right |
| `TiledSheet.HIDDEN` | 8: not drawn |

A quarter turn clockwise is `DIAGONAL + HORIZONTAL`.

```js
room.setTile(0, x, y, [12, TiledSheet.HORIZONTAL])   // tile 12 of the map, facing the other way
map.sheet.info([12, 0]).solid                        // what it is, however it is placed
```

A tile larger than the map's cells stands on the bottom left of its cell and goes up and right from there, moved by its
tileset's offset, as in the editor. `bounds(tile)` says where, and `reach` how far any of them goes.
