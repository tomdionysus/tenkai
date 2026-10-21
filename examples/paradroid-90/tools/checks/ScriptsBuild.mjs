// The scripts build: the reference build, a build of the game that runs the original's object scripts through an
// interpreter and agrees with the original on every play. The checks compare the game against it (versus, looks,
// sounds; plays with GAME=scripts). It runs from a checkout of the tag `scripts-final`, with its own data, at
// build/scripts-build:
//
//   git clone -b scripts-final <the paradroid-90 bundle named in TODO/README.md> build/scripts-build
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.mjs'

const WHERE = path.join(OriginalGame.root, 'build/scripts-build')

export class ScriptsBuild {
  /**
   * The scripts build loaded: { Voyage, Random, names, data, state }, `make(stick, start)` a game from the start
   * (its fields given other values by `start`, as a play may give them), and `module(name)` one of its modules.
   */
  static async load () {
    if (!fs.existsSync(path.join(WHERE, 'common/Voyage.js'))) {
      throw new Error('the scripts build is not checked out: git clone -b scripts-final <the paradroid-90 bundle> build/scripts-build')
    }
    const src = (name) => import(path.join(WHERE, 'common', name + '.js'))
    const { Voyage } = await src('Voyage')
    const { Names } = await src('Names')
    const { GameData } = await src('GameData')
    const { Random } = await src('Random')
    const read = (file) => fs.readFileSync(path.join(WHERE, 'data', file), 'utf8')
    const names = new Names(JSON.parse(read('names.json')))
    const data = GameData.read(read)
    const state = JSON.parse(read('start.json'))
    return { Voyage, Random, names, data, state, module: src, make: (stick, start = {}) => new Voyage({ state: Object.assign({}, state, start), names, data, stick }) }
  }
}
