// The front end (src/Title.ts, src/Ending.ts) run instead of the game: which piece shows, the moment before
// input reaches a new piece (the click or key that left the start screen must not reach the title too: its
// mouse-down comes after the start screen's pointer-down), keys and clicks to it, the title tune and its fade,
// and what follows a piece: the title gives way to the commander screen and its tune; an end sequence to the
// page again, a new game.

import { Title } from './Title.ts'
import { Ending } from './Ending.ts'
import type { Input, Page } from '../../../index.ts'
import type { FrontendPictures } from './FrontendAssets.ts'

/** The sound as the front end uses it (src/GameSound.ts). */
export interface FrontEndSound {
  effect (id: number, channel?: number): unknown
  silence (): void
  playTune (n: number | string): void
  stopTune (): void
  tune: { volume: number } | null
}

/** What the title asks of the music. */
export type MusicCue = 'play' | 'fade' | 'stop'

/** The parts of a {@link FrontEnd}. */
export interface FrontEndParts {
  page: Pick<Page, 'now'>
  sound: FrontEndSound
  input: Pick<Input, 'pressedAny' | 'releasedAny'>
  assets: FrontendPictures
  document: Document
  onEnded: () => void
  grace?: number
}

/** The title's tune fading: the seconds left, of the whole. */
interface TuneFade {
  left: number
  total: number
}

export class FrontEnd {
  declare document: Document
  declare page: Pick<Page, 'now'>
  declare sound: FrontEndSound
  declare input: Pick<Input, 'pressedAny' | 'releasedAny'>
  declare assets: FrontendPictures
  declare onEnded: () => void
  declare grace: number
  declare piece: Title | Ending | null
  declare from: number
  declare tuneFade: TuneFade | null

  /**
   * @param parts
   * @param parts.page The page's clock
   * @param parts.sound
   * @param parts.input The engine's input (any key, down or up, reaches the piece)
   * @param parts.assets The front end's pictures and data (FrontendAssets.load)
   * @param parts.document Where the pieces' scratch canvases are made
   * @param parts.onEnded `onEnded()`: an end sequence is done (a new game)
   * @param parts.grace Milliseconds before input reaches a new piece (default 300)
   */
  constructor ({ page, sound, input, assets, document, onEnded, grace = 300 }: FrontEndParts) {
    this.document = document
    this.page = page
    this.sound = sound
    this.input = input
    this.assets = assets
    this.onEnded = onEnded
    this.grace = grace
    this.piece = null
    this.from = 0
    this.tuneFade = null
  }

  /** Whether a piece shows (the game is held). */
  get showing (): boolean { return this.piece !== null }

  /** The title sequence. */
  title (): void {
    this.show(new Title(this.assets, { document: this.document, onMusic: (what, seconds) => this.music(what, seconds) }))
  }

  /** An end sequence: the end texts for a bulb exploded or the self-destruct. */
  ending (text: 'bulb' | 'destruct', bulb: number): void {
    this.show(new Ending(this.assets, {
      document: this.document,
      text,
      bulb,
      onEffect: (id, channel) => this.sound.effect(id, channel),
      onStopMusic: () => this.sound.silence()
    }))
  }

  // A piece takes over; input reaches it from `grace` ms on
  show (piece: Title | Ending): void {
    this.piece = piece
    this.from = this.page.now() + this.grace
  }

  /** A key or a click to the piece, once the moment has passed. */
  send (kind: string): void {
    if (this.piece && this.page.now() >= this.from) this.piece.input(kind)
  }

  // The title tune: played, faded (the volume down over `seconds`), stopped
  music (what: MusicCue, seconds?: number): void {
    switch (what) {
      case 'play': this.sound.playTune('title'); break
      case 'fade': this.tuneFade = { left: Number(seconds), total: Number(seconds) }; break
      case 'stop':
        this.tuneFade = null
        this.sound.stopTune()
        break
    }
  }

  /** The fade forgotten (something else has stopped the tune). */
  stopFade (): void {
    this.tuneFade = null
  }

  /** One frame of the piece showing. */
  update (dt: number): void {
    const piece = this.piece
    if (!piece) return
    // Any key, down or up (the title's animation ends on a release)
    if (this.input.pressedAny()) this.send('key')
    if (this.input.releasedAny()) this.send('keyup')
    piece.update(dt)
    if (this.tuneFade && this.sound.tune) {
      this.tuneFade.left = Math.max(0, this.tuneFade.left - dt)
      this.sound.tune.volume = this.tuneFade.left / this.tuneFade.total
    }
    if (!piece.done) return
    if (piece instanceof Title) {
      this.piece = null
      this.tuneFade = null
      this.sound.stopTune()
      this.sound.playTune(0)
    } else this.onEnded()
  }

  draw (context: CanvasRenderingContext2D): void {
    if (this.piece) this.piece.draw(context)
  }
}
