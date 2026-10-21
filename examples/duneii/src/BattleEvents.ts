// The server's events in a battle, each to the part that answers it: a message to the top bar's line, a hint to the
// hint box, a sound played, the radar switched, a unit blinking, an explosion started, a death shown, and the end
// of the mission in a box with no picture (as the original: GUI_DisplayModalMessage), clicked away to the Mentat's
// word on it. A structure placed selects its yard again, its hint once a game, as the original does.

import type { GameEvent } from '../../../index.ts'
import type { Announcer } from './Announcer.ts'
import type { Battle } from './Battle.ts'
import type { Deaths } from './Deaths.ts'
import type { Explosions } from './Explosions.ts'
import type { GameSounds } from './GameSounds.ts'
import type { HintBox } from './HintBox.ts'
import type { HintPolicy } from './HintPolicy.ts'
import type { Interaction } from './Interaction.ts'
import type { Orders } from './Orders.ts'
import type { Radar } from './Radar.ts'
import type { Selection } from './Selection.ts'
import type { TopBar } from './TopBar.ts'
import type { UnitSprites } from './UnitSprites.ts'
import type { DuneEvent, EventData } from '../common/types.ts'

/** The options of {@link BattleEvents}. */
export interface BattleEventsOptions {
  top: TopBar
  hint: HintBox
  hints: HintPolicy
  sounds: GameSounds
  radar: Radar
  unitSprites: UnitSprites
  explosions: Explosions
  deaths: Deaths
  announcer: Announcer
  selection: Selection
  interaction: Interaction
  orders: Orders
  battle: Battle
  strings: string[]
  messages: string[]
}

export class BattleEvents {
  declare top: TopBar
  declare hint: HintBox
  declare hints: HintPolicy
  declare sounds: GameSounds
  declare radar: Radar
  declare unitSprites: UnitSprites
  declare explosions: Explosions
  declare deaths: Deaths
  declare announcer: Announcer
  declare selection: Selection
  declare interaction: Interaction
  declare orders: Orders
  declare battle: Battle
  declare strings: string[]
  declare messages: string[]

  /**
   * @param options
   * @param options.top
   * @param options.hint
   * @param options.hints The hints the page shows itself
   * @param options.sounds
   * @param options.radar
   * @param options.unitSprites
   * @param options.explosions
   * @param options.deaths
   * @param options.announcer
   * @param options.selection
   * @param options.interaction
   * @param options.orders
   * @param options.battle
   * @param options.strings DUNE.ENG
   * @param options.messages MESSAGE.ENG
   */
  constructor ({ top, hint, hints, sounds, radar, unitSprites, explosions, deaths, announcer, selection, interaction, orders, battle, strings, messages }: BattleEventsOptions) {
    this.top = top
    this.hint = hint
    this.hints = hints
    this.sounds = sounds
    this.radar = radar
    this.unitSprites = unitSprites
    this.explosions = explosions
    this.deaths = deaths
    this.announcer = announcer
    this.selection = selection
    this.interaction = interaction
    this.orders = orders
    this.battle = battle
    this.strings = strings
    this.messages = messages
  }

  // The original's sound ids: production complete (its feedback 0), a unit delivered (Unit_Create's phrase)
  static get COMPLETE () { return 11 }
  static get DEPLOYED () { return 14 }
  // DUNE.ENG's end of the mission
  static get MISSION_WON () { return 82 }
  static get MISSION_LOST () { return 83 }
  static get NO_PICTURE () { return -1 }

  /** A server's event (Tenkai's GameEvent, as the client hands it over). */
  event (received: GameEvent): void {
    // The game's own server sends only the battle's events
    const event = received as DuneEvent
    switch (event.name) {
      case 'message':
        this.top.say(event.data.text, event.data.importance || 0)
        break
      case 'hint':
        this.hint.show(this.messages[event.data.message] || '', event.data.sprite)
        break
      case 'placed':
        this.placed(event.data)
        break
      case 'ready':
        this.sounds.play(BattleEvents.COMPLETE)
        break
      case 'delivered':
        this.sounds.play(BattleEvents.DEPLOYED)
        break
      case 'voice':
        this.sounds.play(event.data.voice)
        break
      case 'radar':
        this.radar.switched(event.data.on)
        break
      case 'shot':
        // The bullet itself is the state's (Bullets); its sound where the player sees the gun
        if (event.data.sound && this.battle.seen(event.data.from)) this.sounds.play(event.data.sound)
        break
      case 'won':
      case 'lost':
        this.hint.show(this.strings[event.name === 'won' ? BattleEvents.MISSION_WON : BattleEvents.MISSION_LOST] || '', BattleEvents.NO_PICTURE, () => this.orders.send({ order: 'proceed' }))
        break
      case 'blink':
        this.unitSprites.blink(event.data.unit)
        break
      case 'explosion':
        // An explosion of a type where the server says (a sandworm's swallow, a killed worm's burst)
        this.explosions.start(event.data.type, event.data.x, event.data.y)
        break
      case 'exploding':
        // A structure's explosions (its script's Explode); its rubble and the rest follow when it is gone
        this.deaths.died(event.data)
        break
      case 'destroyed':
        if (event.data.unit === undefined) break
        this.deaths.died(event.data)
        this.announcer.destroyed(event.data)
        break
      default:
    }
  }

  /**
   * A structure placed: the original selects the yard again (its hint, once a game, before the placed structure's
   * the server sends); its placing panel stays up until the hint is clicked away.
   */
  placed (data: EventData['placed']): void {
    const yard = data.yard !== undefined ? this.battle.structure(data.yard) : null
    if (!yard) return
    this.selection.clear()
    this.selection.structure = data.yard
    this.interaction.hold(data.type)
    if (!this.hints.selected(yard, () => this.interaction.release())) this.interaction.release()
  }
}
