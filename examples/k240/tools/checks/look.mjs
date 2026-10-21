// The remake's screen drawn in Node by the client's own painters, from a game run by the server's own classes: a
// mission started from a seed (the original's, caught where it lays out the belt, by default), run a number of
// frames, and the main view written as a PNG through the game's palette, to set beside the original's shot.
//
//   node tools/checks/look.mjs <out.png> [frames 0] [scenario 1] [seed f809f6] [rotation 0]
import fs from 'fs'
import { IndexedSurface } from '../../../../index.js'
import { GameData } from '../../remake/src/GameData.js'
import { K240Game } from '../../remake/game/K240Game.js'
import { AssetLoader } from '../../remake/client/AssetLoader.js'
import { AsteroidPainter } from '../../remake/client/AsteroidPainter.js'
import { WindowArt } from '../../remake/client/WindowArt.js'
import { TextPainter } from '../../remake/client/TextPainter.js'
import { MainView } from '../../remake/client/MainView.js'
import { ClientFiles } from './ClientFiles.mjs'
import { ClientPictures } from './ClientPictures.mjs'

const [out, framesArg, scenarioArg, seedArg, rotationArg] = process.argv.slice(2)
const frames = Number(framesArg || 0)
const seedHex = seedArg || 'f809f6'
const seed = [0, 2, 4].map((i) => parseInt(seedHex.slice(i, i + 2), 16))
const data = GameData.read((f) => fs.readFileSync(new URL('../../remake/data/' + f, import.meta.url), 'utf8'))
const game = new K240Game({ data, seed })
const player = game.join('look')
game.act(player, { type: 'scenario', scenario: Number(scenarioArg || 1) })
game.act(player, { type: 'start' })
game.act(player, { type: 'play' })
for (let i = 0; i < frames; i += 2) game.tick([])
const state = game.view(player)

const assets = await new AssetLoader({ files: new ClientFiles() }).load()
const text = new TextPainter({ fonts: assets.fonts, texts: assets.texts })
const art = new WindowArt({ pictures: assets.pictures, layout: assets.layout })
const view = new MainView({ pictures: assets.pictures, asteroid: new AsteroidPainter({ pictures: assets.pictures, rotations: assets.rotations }), art, text, layout: assets.layout })
const frame = new IndexedSurface({ width: 320, height: 200 })
view.paint(frame, state, { mode: 'asteroid', rotation: Number(rotationArg || 0), frames: 0, slot: 1, raceKey: assets.races[game.scenario].key, extracted: [] })
ClientPictures.write(out, frame, assets.palettes.game)
console.log('wrote ' + out + ': ' + state.watching.name + ' ' + state.date)
