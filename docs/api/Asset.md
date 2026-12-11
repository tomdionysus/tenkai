# Asset

`lib/Asset.ts`

An image: a sprite sheet, tile sheet or background. It wraps an HTML `<img>` element.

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
// tiles.element is the loaded <img>
```

## Constructor options

| Option | Meaning |
|--------|---------|
| `name` | The asset's name. |
| `src` | The image URL. |

## Properties

| Property | Meaning |
|----------|---------|
| `name`, `src` | As given. |
| `element` | The `<img>` element, created by `load()`. |

## Methods

### `load({ signal })`

Creates the image element and loads it. Returns a promise of the asset, rejected with
`'Asset failed to load: <src>'` if it fails. `signal`, an `AbortSignal` (optional), cancels the loading when it
aborts: the promise is then rejected with the signal's reason.

## See also

[AssetCache](AssetCache.md), for images loaded by path when first needed rather than all at start-up.
