// The scripts build: the remake that ran the original's object scripts, which agrees with the original on every play,
// kept as the reference the new game is compared against (versus, looks, sounds; plays with GAME=scripts). It is no
// longer in the tree: it runs from a checkout of the tag `scripts-final`, with its own data, at build/scripts-build:
//
//   git worktree add --detach build/scripts-build scripts-final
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
    if (!fs.existsSync(path.join(WHERE, 'remake/src/Voyage.js'))) {
      throw new Error('the scripts build is not checked out: git worktree add --detach build/scripts-build scripts-final')
    }
    const src = (name) => import(path.join(WHERE, 'remake/src', name + '.js'))
    const { Voyage } = await src('Voyage')
    const { Names } = await src('Names')
    const { GameData } = await src('GameData')
    const { Random } = await src('Random')
    const read = (file) => fs.readFileSync(path.join(WHERE, 'remake/data', file), 'utf8')
    const names = new Names(JSON.parse(read('names.json')))
    const data = GameData.read(read)
    const state = JSON.parse(read('start.json'))
    return { Voyage, Random, names, data, state, module: src, make: (stick, start = {}) => new Voyage({ state: Object.assign({}, state, start), names, data, stick }) }
  }
}
