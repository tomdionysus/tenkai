import type { IndexedSurface } from '../../../index.ts'
import type { Beast } from './Beast.ts'
import type { PictureMode } from './PictureMode.ts'
import type { PlayMode } from './PlayMode.ts'
import type { Soundtrack } from './Soundtrack.ts'
import type { PictureData } from './types.ts'

/** A full picture, loaded. */
export interface Picture {
  surface: IndexedSurface
  data: PictureData
}

/**
 * The game from the title to the end: the title, a new game, the pictures shown while a place loads, the game over
 * and back to the title, the ending. Where each picture is on the screen is where the original's display window and
 * fetch put it against the play's: the 320 wide ones 16 pixels left of it (so 16 pixels of each side are outside
 * the remake's screen), the 256 by 160 ones 16 pixels in from its left and its top.
 */
export class Flow {
  static readonly WIDE_AT = { x: -16, y: 0 }
  static readonly LOADING_AT = { x: 16, y: 16 }
  /** How long a picture stays while a place loads (the original's time reading the disk) */
  static readonly LOADING_FRAMES = 100
  /** The tune of the ending */
  static readonly ENDING_TUNE = 1

  declare engine: Beast
  declare pictureMode: PictureMode
  declare pictures: Map<string, Picture>
  declare soundtrack: Soundtrack
  /** A new game's play, its variables as the original sets them for one */
  declare newGame: () => PlayMode

  constructor ({ engine, pictureMode, pictures, soundtrack, newGame }: { engine: Beast, pictureMode: PictureMode, pictures: Map<string, Picture>, soundtrack: Soundtrack, newGame: () => PlayMode }) {
    this.engine = engine
    this.pictureMode = pictureMode
    this.pictures = pictures
    this.soundtrack = soundtrack
    this.newGame = newGame
  }

  /** The title, faded in; fire starts a game. */
  title (): void {
    this.show('title', Flow.WIDE_AT, true, 'fire', () => this.start())
  }

  /** A new game, played. */
  start (): void {
    this.engine.setMode(this.newGame().with(this))
  }

  /** The picture a place has while it loads ($7D58), by its file; then play goes on. */
  loading (file: number, play: PlayMode): void {
    const name = [...this.pictures.entries()].find(([, p]) => p.data.file === file)?.[0]
    if (!name) {
      this.engine.setMode(play)
      return
    }
    this.show(name, Flow.LOADING_AT, false, Flow.LOADING_FRAMES, () => this.engine.setMode(play))
  }

  /** Dead: the game over picture faded in until fire, faded out, and the title again ($4E64). */
  gameOver (): void {
    this.show('game-over', Flow.WIDE_AT, true, 'fire', () => this.title())
  }

  /** Zelek beaten: the ending's tune and picture, for good ($84A4). */
  ending (place: string): void {
    this.soundtrack.request(place, Flow.ENDING_TUNE)
    this.show('ending', Flow.WIDE_AT, true, 'forever', () => {})
  }

  show (name: string, at: { x: number, y: number }, fade: boolean, hold: 'fire' | 'forever' | number, then: () => void): void {
    const p = this.pictures.get(name)!
    this.engine.setMode(this.pictureMode.show({ picture: p.surface, colours: p.data.palette, at, fade, hold, then }))
  }
}
