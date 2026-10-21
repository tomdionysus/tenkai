// The page's running of the game: the view's own state (which view, the click mode, the building slot, the buttons
// taken out of the menus, the quick selection's keys), each frame's step (the message line, the next message opened
// when nothing else is), the frame painted (the asteroid view, or black under a full screen), its palette (the game's
// with the blinking lights, the dimmed one under a window), and the pointer's shape.

import type { IndexedSurface, Palette } from '../../../index.ts'
import type { K240View, ScreensData } from '../common/types.ts'
import type { Effects } from './Effects.ts'
import type { Gui } from './Gui.ts'
import type { MainView } from './MainView.ts'
import type { MessageWindow } from './MessageWindow.ts'
import type { ViewState } from './types.ts'

/** The options of a {@link PlayScreen}. */
export interface PlayScreenOptions {
  gui: Gui
  view: MainView
  messages: MessageWindow
  state: ViewState
  effects: Effects
}

export class PlayScreen {
  declare effects: Effects
  declare gui: Gui
  declare view: MainView
  declare messages: MessageWindow
  declare state: ViewState
  declare frames: number
  declare lastNotice: number
  /** The message line's text this frame. */
  declare message?: string | null
  /** The alien race whose buildings the asteroid painter has. */
  declare race?: string

  /**
   * @param options
   * @param options.gui
   * @param options.view
   * @param options.messages
   * @param options.state The view's own state, shared with the input and commands
   * @param options.effects The explosions and flashes on the view
   */
  constructor ({ gui, view, messages, state, effects }: PlayScreenOptions) {
    this.effects = effects
    this.gui = gui
    this.view = view
    this.messages = messages
    this.state = state
    this.frames = 0
    this.lastNotice = 0
  }

  /** The view's own state at the start: the asteroid view, building mode, slot 1, the empty places for buttons. */
  static start (layout: ScreensData): ViewState {
    return {
      mode: 'asteroid',
      click: 'build',
      slot: 1,
      rotation: 0,
      names: true,
      paths: false,
      grid: false,
      paused: false,
      version: null,
      quick: new Array(10).fill(null),
      extracted: layout.mainView.slots.buttons.map((b, i) => Object.assign({}, b, { slot: i === 0 }))
    }
  }

  step (): void {
    this.frames++
    this.gui.frames = this.frames
    this.effects.step()
    const session = this.gui.session
    const s = session.state
    this.message = this.gui.step()
    if (!s || s.phase !== 'playing') return
    // Out of the belt, watching it: said on the message line while nothing else is
    if (s.out && !this.message) this.message = PlayScreen.OUT
    this.keepSounds(s)
    if (s.watching === null && s.colonies && s.colonies[0]) session.act({ type: 'watch', slot: s.colonies[0].slot })
    const c = s.corporation
    if (c && c.message && !this.messages.open && !this.gui.engine.topScreen) this.messages.showMessage(c.message)
    if (c) {
      for (const n of c.notices) {
        if (n.id <= this.lastNotice) continue
        this.lastNotice = n.id
        if (n.speech !== undefined) this.gui.speech(n.speech)
        if (n.text) this.gui.say(n.text)
      }
    }
  }

  /**
   * The sounds the original keeps going while their cause shows: a vortex's or a crawler's (14) on the watched
   * asteroid's view, the comet's (15) on the belt map; each stopped when it does not.
   */
  keepSounds (s: K240View): void {
    const onMap = !!(this.gui.picker && this.gui.picker.opened)
    const a = s.watching
    const wandering = !onMap && this.state.mode === 'asteroid' && !!a && (a.effects || []).some((e) => e.kind === 'vortex' || e.kind === 'crawler')
    this.sound(14, wandering)
    this.sound(15, onMap && !!s.comet)
  }

  sound (n: number, on: boolean): void {
    if (on) this.gui.keep(n)
    else this.gui.stopEffect(n)
  }

  static get OUT (): string { return 'YOUR CORPORATION IS OUT OF THE BELT' }

  /** What shows when the belt has no seat for the player (no asteroid free). */
  static get FULL (): string[] { return ['NO ASTEROID IS FREE IN THE BELT', 'TRY AGAIN LATER'] }

  /** A refusal from the server: its text on the message line. */
  refused (text: number | string): void {
    this.gui.say(text)
  }

  paint (frame: IndexedSurface): void {
    const s = this.gui.session.state
    if (!s || s.phase !== 'playing') {
      frame.clear()
      if (s && s.phase === 'full') PlayScreen.FULL.forEach((line, i) => this.gui.text.draw(frame, line, 160 - line.length * 4, 90 + i * 12, { font: 'game', colour: 12, window: false }))
      return
    }
    const v = this.state
    this.view.paint(frame, s, Object.assign({}, v, { frames: this.frames, message: this.message, effects: this.effects, raceKey: this.raceKey(s), extracted: v.extracted.filter((b) => !b.slot), slotPressed: v.extracted[0].pressed }))
  }

  raceKey (s: K240View): string {
    const r = s.race === undefined ? undefined : this.gui.assets.races[s.race]
    const key = r ? r.key : ''
    if (key !== this.race) {
      this.race = key
      const aliens = this.gui.pictures.groups.aliens[key]
      this.view.asteroid.race(aliens ? aliens.buildings : {})
    }
    return key
  }

  /** The palette: the game's, its lights blinking every 14 frames while nothing is open over the view. */
  palette (): Palette {
    const p = this.gui.palettes
    if (this.gui.engine.topScreen) return p.game
    return Math.trunc(this.frames / 14) % 2 ? p.gameCycled : p.game
  }

  /** The pointer's shape: 0 the build hand (also everywhere but the asteroid view), 1 demolish, 2 the ship arrow. */
  pointerShape (): number {
    if (this.gui.engine.topScreen) return 0
    switch (this.state.click) {
      case 'demolish': return 1
      case 'ships': return 2
      default: return 0
    }
  }
}
