// A round of play as a mode: the stage made as it is entered, stepped each game step, its HUD drawn over the
// world, everything off the world as it is left.

export class PlayMode {
  /**
   * @param {object} parts
   * @param {function} parts.make `make()`: the round's Stage (StageFactory.make with the layout and the carry)
   * @param {StageHud} parts.hud
   * @param {string} parts.music The round's music
   * @param {Sound} parts.sound
   */
  constructor ({ make, hud, music, sound }) {
    this.make = make
    this.hud = hud
    this.music = music
    this.sound = sound
    this.stage = null
  }

  enter () {
    this.stage = this.make()
    this.sound.playTrack(this.music)
  }

  exit () { this.stage.destroy() }
  update () { this.stage.step() }
  draw (context) { this.hud.draw(context, this.stage.view) }
}
