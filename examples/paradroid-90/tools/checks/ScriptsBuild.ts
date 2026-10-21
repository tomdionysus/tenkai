// The scripts build: the reference build, a build of the game that runs the original's object scripts through an
// interpreter and agrees with the original on every play. The checks compare the game against it (versus, looks,
// sounds; plays with GAME=scripts). It runs from a checkout of the tag `scripts-final`, with its own data, at
// build/scripts-build:
//
//   git clone -b scripts-final <the paradroid-90 bundle named in TODO/README.md> build/scripts-build
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.ts'
import type { StartState } from '../../common/types.ts'
import type { Names } from '../../common/Names.ts'
import type { GameData } from '../../common/GameData.ts'
import type { CheckedEvent, CheckedGame, CheckStick } from './types.ts'

/** The scripts build's game: as the checks drive it, its cues and its world (its ship's palette, its generator). */
export interface ScriptsGame extends CheckedGame {
  cues: CheckedEvent[]
  random?: { next (): number }
  world: { ship: { palette: number }, random?: { next (): number } }
}

/** A generator's class, whose draws the checks count. */
export interface GeneratorClass {
  prototype: { next (): number }
}

/** The scripts build loaded (see `load`). */
export interface ScriptsBuildModules {
  Voyage: new (options: { state: StartState, names: Names, data: GameData, stick: CheckStick }) => ScriptsGame
  Random: GeneratorClass
  names: Names
  data: GameData
  state: StartState
  module: (name: string) => Promise<Record<string, unknown>>
  make: (stick: CheckStick, start?: Partial<StartState>) => ScriptsGame
}

const WHERE = path.join(OriginalGame.root, 'build/scripts-build')

export class ScriptsBuild {
  /**
   * The scripts build loaded: { Voyage, Random, names, data, state }, `make(stick, start)` a game from the start
   * (its fields given other values by `start`, as a play may give them), and `module(name)` one of its modules.
   */
  static async load (): Promise<ScriptsBuildModules> {
    if (!fs.existsSync(path.join(WHERE, 'common/Voyage.js'))) {
      throw new Error('the scripts build is not checked out: git clone -b scripts-final <the paradroid-90 bundle> build/scripts-build')
    }
    // The build is the game as it was, in plain JavaScript: its classes are of the shapes the checks drive
    const src = (name: string): Promise<Record<string, unknown>> => import(path.join(WHERE, 'common', name + '.js'))
    const Voyage = (await src('Voyage')).Voyage as ScriptsBuildModules['Voyage']
    const Names = (await src('Names')).Names as new (data: unknown) => Names
    const GameData = (await src('GameData')).GameData as { read (text: (file: string) => string): GameData }
    const Random = (await src('Random')).Random as GeneratorClass
    const read = (file: string): string => fs.readFileSync(path.join(WHERE, 'data', file), 'utf8')
    const names = new Names(JSON.parse(read('names.json')) as unknown)
    const data = GameData.read(read)
    const state = JSON.parse(read('start.json')) as StartState
    return { Voyage, Random, names, data, state, module: src, make: (stick, start = {}) => new Voyage({ state: Object.assign({}, state, start), names, data, stick }) }
  }
}
