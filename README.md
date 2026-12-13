# Tenkai

Tenkai is a game engine written in TypeScript for remaking old games faithfully in the browser, from standard PNG/JPG/MP3/JSON assets. It has nested scenes and entities (sprites), screens over the game, the old machines' ways of drawing (256-colour surfaces and palettes, bit fonts, isometric worlds, early 3D in WebGL), audio and sfx, and, for a game whose rules run on a server, the client's side (`tenkai`) and a server kit for Node (`tenkai/server`). Every game on it follows [the same shape](docs/shape.md). The name is the Tenkai Star of the Suikoden games, which the logo follows.

## Installation

```
npm install https://github.com/tomdionysus/tenkai/releases/download/v0.5.0/tenkai-0.5.0.tgz
```

The version on npm (0.1.2) is an old one. What has changed is in [CHANGELOG.md](CHANGELOG.md).

## Documentation

The documentation is in [docs](docs/README.md):

* [Getting started](docs/getting-started.md) - a sprite on screen and moving in a few minutes.
* [Architecture](docs/architecture.md) - the scene tree, the frame loop, coordinates and drawing order.
* [The shape of a game](docs/shape.md) - the standard path every game follows, from the page to the server.
* [Examples](docs/examples.md) - the layout of a remake and a walkthrough of the example games.
* [Input](docs/input.md), [Audio](docs/audio.md) and [Tile maps](docs/tile-maps.md) - guides to keys, pads and the mouse, to sound, and to worlds of tiles.
* [Point-and-click adventures](docs/point-and-click.md) - building a Myst-style game.
* [API reference](docs/README.md#api-reference) - every class.

Tenkai is a set of ES module classes (`import { GameEngine } from 'tenkai'`). Bundle a game for the browser with any ES module bundler; the examples use [esbuild](https://esbuild.github.io).

## Project map

[`LLMS.yaml`](LLMS.yaml) describes this project for people and for AI agents: what it is, how to integrate with it, the standards it follows and where the documentation is.

## Point-and-click adventures

Alongside scenes, entities and tile maps, Tenkai has the pieces for slideshow-style adventures in the
style of Myst:

* `BufferedScene` - a back buffer and screen, so views are composed rather than redrawn, with dissolve and wipe transitions.
* `Video` - an entity that plays a movie, a range of it, a loop or the movie backwards.
* `Hotspots` - clickable and draggable regions with cursors.
* `SoundManager` - a background loop that cross-fades and sound effects, through Web Audio.
* `AssetCache` - images loaded on demand, for games with hundreds of views.
* `Cursor` - image cursors drawn on the canvas.

See [Point-and-click adventures](docs/point-and-click.md) for how they fit together.

## Examples

* [Arkanoid](examples/arkanoid) - a minimal brick breaker in one short file, the place to start. Run it with `npm run example:arkanoid` and open http://localhost:8046.
* [1945](examples/1945) - a vertically scrolling shoot-em-up. Run it with `npm run example:1945` and open http://localhost:8045.
* [Tim the Enchanter](examples/tim-the-enchanter) - a cat in a tile-based dungeon room, with a built-in map editor. Run it with `npm run example:tim` and open http://localhost:8048.

The remakes of old games from their own code and data, each with its README (the originals are not in the repository): [Blood](examples/blood), [Dune II](examples/duneii), [Golden Axe](examples/golden-axe), [K240](examples/k240), [Monkey Island 2](examples/monkey2), [Myst](examples/myst), [Paradroid 90](examples/paradroid-90), [Shadow of the Beast II](examples/shadow-of-the-beast-2) and [Wreckers](examples/wreckers). Each is run from its folder with `npm run build` and `npm start`. Dune II, Golden Axe, K240, Paradroid 90 and Wreckers run from a clone; Blood, Monkey Island 2, Myst and Shadow of the Beast II also need files from your own copy of the original, as their READMEs say.

## Development

With Node 24, `npm ci` installs and builds the package. `npm run lint` checks the style, `npm run typecheck` the types
of the engine and every game, `npm test` runs the specs, and `npm run test:browser` those that need a real Chrome.
GitHub runs all four for every push to `main` and every pull request. More is in
[Architecture](docs/architecture.md).

## License

Copyright (C) 2018-2026 Tom Cully <tomhughcully@gmail.com>

Tenkai is free software: you can redistribute it and/or modify it under the terms of the GNU General Public
License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any
later version.

Tenkai is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied
warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more
details.

You should have received a copy of the GNU General Public License along with Tenkai, in [LICENSE](LICENSE). If
not, see <https://www.gnu.org/licenses/>.

The example games' assets keep their own licences; see each example's README.
