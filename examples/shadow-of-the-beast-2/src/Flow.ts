import type { IndexedSurface } from '../../../index.ts'
import type { Beast } from './Beast.ts'
import type { IntroMode } from './IntroMode.ts'
import type { PictureMode } from './PictureMode.ts'
import type { PlayMode } from './PlayMode.ts'
import type { Ram } from './Ram.ts'
import type { Soundtrack } from './Soundtrack.ts'
import { TitleMode } from './TitleMode.ts'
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
  /** A picture's fade's frames */
  static readonly FADE_FRAMES = 80

  declare engine: Beast
  declare ram: Ram
  declare titleMode: TitleMode
  declare introMode: IntroMode
  declare pictureMode: PictureMode
  declare pictures: Map<string, Picture>
  declare soundtrack: Soundtrack
  /** A new game's play, its variables as the original sets them for one */
  declare newGame: () => PlayMode

  constructor ({ engine, ram, title, intro, pictureMode, pictures, soundtrack, newGame }: { engine: Beast, ram: Ram, title: (flow: Flow) => TitleMode, intro: (flow: Flow) => IntroMode, pictureMode: PictureMode, pictures: Map<string, Picture>, soundtrack: Soundtrack, newGame: () => PlayMode }) {
    this.engine = engine
    this.ram = ram
    this.titleMode = title(this)
    this.introMode = intro(this)
    this.pictureMode = pictureMode
    this.pictures = pictures
    this.soundtrack = soundtrack
    this.newGame = newGame
  }

  /** The intro (disk 1's), then the title. */
  intro (): void {
    this.engine.setMode(this.introMode)
  }

  /** The intro's second part begins: its sound, the intro's rendering. */
  introSound (): void {
    this.soundtrack.play('intro')
  }

  /** The title, its tune with the music on. */
  title (): void {
    this.soundtrack.title()
    this.engine.setMode(this.titleMode)
  }

  /** A new game, played (the title's tune ended, and the place's started only with the music on). */
  start (): void {
    this.soundtrack.stop()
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

  /** Dead, the tune faded: with the title's game over sequence on, the game over picture faded in over its tune,
   * until the tune has ended (with the music off, until fire), faded out; then the title again ($4E64). */
  gameOver (): void {
    if (!this.ram.b(TitleMode.GAME_OVER)) {
      this.soundtrack.stop()
      this.title()
      return
    }
    const tune = this.soundtrack.gameOver()
    this.show('game-over', Flow.WIDE_AT, true, tune === null ? 'fire' : Math.max(0, tune - Flow.FADE_FRAMES), () => this.title())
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
