# Asset

`lib/Asset.ts`

An image: a sprite sheet, tile sheet or background. It wraps an HTML `<img>` element, and
the same image decoded.

Normally you do not create assets yourself. Declare them on the engine, and look them up by name once the
game has started:

```js
// in your GameEngine constructor
this.addAsset('sprites', 'assets/sprites.png')

// in init() or later
var sheet = this.getAsset('sprites')
```

`start()` loads every declared asset before calling `init`. If any fails to load, the start fails with an
error naming the file.

## Using one directly

```js
import { Asset } from 'tenkai'

const tiles = await new Asset({ name: 'tiles', src: 'assets/tiles.png' }).load()
context.drawImage(tiles.bitmap || tiles.element, 0, 0)
```

## Constructor options

| Option | Meaning |
|--------|---------|
| `name` | The asset's name. |
| `src` | The image URL. |
| `decode` | False leaves the image undecoded, with no `bitmap`: see [Decoding](#decoding). Default true. |

## Properties

| Property | Meaning |
|----------|---------|
| `name`, `src`, `decode` | As given. |
| `element` | The `<img>` element, created by `load()`. |
| `bitmap` | The image decoded, an `ImageBitmap`, made by `load()`. Undefined if none could be made, as of an SVG with no size, or with `decode: false`. |

## Decoding

A browser decodes an `<img>` only when it is first drawn, and a large one can hold up that frame by several frames' time.
So `load()` also makes an `ImageBitmap`, which puts the decoding in the loading, and `Sheet`, `BitmapFont`,
`PictureAtlas` and `BackgroundScene` draw that. Code of your own that draws an asset should do the same, as above.

- It takes memory for as long as the asset is kept: 4 bytes a pixel, so 16 MB for 2048 x 2048.
- Loading takes somewhat longer, as the decoding is now part of it.
- For WebGL use `element`: the settings that flip a texture or multiply its alpha do not apply to an `ImageBitmap`.
- An image you only use the `element` of, for WebGL or to read its pixels, needs no bitmap: declare it with
  `this.addAsset('tiles', 'assets/tiles.png', { decode: false })`, and that memory is not taken.

## Methods

### `load({ signal })`

Creates the image element, loads it and, unless `decode` is false, decodes it. Returns a promise of the asset, rejected with
`'Asset failed to load: <src>'` if it fails. `signal`, an `AbortSignal` (optional), cancels the loading when it
aborts: the promise is then rejected with the signal's reason.
Loading again frees the last `bitmap`.

## See also

[AssetCache](AssetCache.md), for images loaded by path when first needed rather than all at start-up.
