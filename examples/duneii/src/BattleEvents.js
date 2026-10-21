// The server's events in a battle, each to the part that answers it: a message to the top bar's line, a hint to the
// hint box, a sound played, the radar switched, a unit blinking, an explosion started, a death shown, and the end
// of the mission in a box with no picture (as the original: GUI_DisplayModalMessage), clicked away to the Mentat's
// word on it. A structure placed selects its yard again, its hint once a game, as the original does.

export class BattleEvents {
  /**
   * @param {object} options
   * @param {TopBar} options.top
   * @param {HintBox} options.hint
   * @param {HintPolicy} options.hints The hints the page shows itself
   * @param {GameSounds} options.sounds
   * @param {Radar} options.radar
   * @param {UnitSprites} options.unitSprites
   * @param {Explosions} options.explosions
   * @param {Deaths} options.deaths
   * @param {Announcer} options.announcer
   * @param {Selection} options.selection
   * @param {Interaction} options.interaction
   * @param {Orders} options.orders
   * @param {Battle} options.battle
   * @param {object} options.strings DUNE.ENG
   * @param {object} options.messages MESSAGE.ENG
   */
  constructor ({ top, hint, hints, sounds, radar, unitSprites, explosions, deaths, announcer, selection, interaction, orders, battle, strings, messages }) {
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

  event (event) {
    const data = event.data
    switch (event.name) {
      case 'message':
        this.top.say(data.text, data.importance || 0)
        break
      case 'hint':
        this.hint.show(this.messages[data.message] || '', data.sprite)
        break
      case 'placed':
        this.placed(data)
        break
      case 'ready':
        this.sounds.play(BattleEvents.COMPLETE)
        break
      case 'delivered':
        this.sounds.play(BattleEvents.DEPLOYED)
        break
      case 'voice':
        this.sounds.play(data.voice)
        break
      case 'radar':
        this.radar.switched(data.on)
        break
      case 'shot':
        // The bullet itself is the state's (Bullets); its sound where the player sees the gun
        if (data.sound && this.battle.seen(data.from)) this.sounds.play(data.sound)
        break
      case 'won':
      case 'lost':
        this.hint.show(this.strings[event.name === 'won' ? BattleEvents.MISSION_WON : BattleEvents.MISSION_LOST] || '', BattleEvents.NO_PICTURE, () => this.orders.send({ order: 'proceed' }))
        break
      case 'blink':
        this.unitSprites.blink(data.unit)
        break
      case 'explosion':
        // An explosion of a type where the server says (a sandworm's swallow, a killed worm's burst)
        this.explosions.start(data.type, data.x, data.y)
        break
      case 'exploding':
        // A structure's explosions (its script's Explode); its rubble and the rest follow when it is gone
        this.deaths.died(data)
        break
      case 'destroyed':
        if (data.unit === undefined) break
        this.deaths.died(data)
        this.announcer.destroyed(data)
        break
      default:
    }
  }

  /**
   * A structure placed: the original selects the yard again (its hint, once a game, before the placed structure's
   * the server sends); its placing panel stays up until the hint is clicked away.
   */
  placed (data) {
    const yard = data.yard !== undefined ? this.battle.structure(data.yard) : null
    if (!yard) return
    this.selection.clear()
    this.selection.structure = data.yard
    this.interaction.hold(data.type)
    if (!this.hints.selected(yard, () => this.interaction.release())) this.interaction.release()
  }
}
