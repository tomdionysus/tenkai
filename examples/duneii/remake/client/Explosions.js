// The explosions on the map, as the original runs them (OpenDUNE's explosion.c; the Amiga's own command lists in
// data/explosions.json): each a Tenkai CommandList from its type (a shot's impact, a vehicle's or a structure's
// death), one command a pass of the Amiga's explosion loop, a pass every 3 GUI ticks (50 a second), waiting out its
// timeouts on the GUI ticks (measured in the emulator: small impacts 13-35 GUI ticks there, 23 on average, as the
// loop slows under load, about 23 here; type 2 43 there, about 49 here: the user's choice, longer than a pass
// every 2): show a sprite, wait, wait a
// random time, move up (smoke rising), play its sound (`voice`: heard where the player has seen), shake the screen
// (`shake`), or stop. Tile damage and blooms are the server's or not yet done. Shown, with the server's bullets in
// flight, as Tenkai entities (kept by a Roster) over the units in the map's scene of things, centred on their
// positions. Only the page's: what happens to the battle is the server's.

import { CommandList, Entity, Roster } from '../../../../index.js'

export class Explosions {
  /**
   * @param {object} options
   * @param {object} options.explosions The explosion types' command lists
   * @param {object[]} options.units The unit table (the bullets' pictures)
   * @param {MapCanvases} options.canvases The sprites' pictures
   * @param {Scene} options.scene Where the entities go (the map's things)
   * @param {GameSounds} options.sounds An explosion's sound (the Amiga's own id), heard where the player has seen
   * @param {Battle} options.battle What the player has seen
   * @param {Shake} options.shake The screen shaken (a structure's explosion, a spice bloom's tremor)
   * @param {UnitFacings} options.facings A rocket's sixteen facings
   */
  constructor ({ explosions, units, canvases, scene, sounds, battle, shake, facings }) {
    this.facings = facings
    this.sounds = sounds
    this.battle = battle
    this.shake = shake
        this.sprites = canvases.sprites
    this.types = explosions.types
    this.units = units
    this.roster = new Roster({ scene, name: 'explosion', make: () => new Entity({ z: Explosions.Z }) })
    this.active = []
    this.time = 0
    this.made = 0
  }

  // GUI ticks between passes of the explosion loop (the original's under load; the user, 2026-10-13: longer)
  static get BIG () { return 15 }
  static get PASS () { return 3 }
  // The unit table's display mode of a rocket
  static get ROCKET () { return 2 }
  static get MAX () { return 32 }
  static get Z () { return 2 }

  // What the explosion commands do; those that are the server's, or not yet done, do nothing
  static get HANDLERS () {
    const nothing = () => {}
    return {
      SET_SPRITE: (c, n) => { c.explosion.sprite = n },
      SET_TIMEOUT: (c, n, now) => c.wait(n, now),
      SET_RANDOM_TIMEOUT: (c, n, now) => c.wait(c.random(n + 1), now),
      MOVE_Y_POSITION: (c, n) => { c.explosion.y += n },
      TILE_DAMAGE: nothing,
      PLAY_VOICE: (c, n) => { if (n) c.explosion.owner.voice(n, c.explosion) },
      SCREEN_SHAKE: (c) => c.explosion.owner.shake.start(),
      SET_ANIMATION: nothing,
      BLOOM_EXPLOSION: nothing
    }
  }

  /** An explosion's sound, where the player has seen the ground. */
  voice (id, e) {
    if (this.battle.seen(e)) this.sounds.play(id)
  }

  static tileOf (x, y) {
    return ((y >> 8) << 6) | (x >> 8)
  }

  /** An explosion of a type at a position (256ths of a tile); one already on that tile stops (as the original). */
  start (type, x, y) {
    const commands = this.types[type]
    if (!commands) return
    const tile = Explosions.tileOf(x, y)
    this.active = this.active.filter((e) => e.tile !== tile)
    if (this.active.length >= Explosions.MAX) return
    const e = { id: 'e' + this.made++, sprite: 0, x, y, tile, owner: this }
    e.list = new CommandList({ commands, handlers: Explosions.HANDLERS, now: this.time, perTick: 1 })
    e.list.explosion = e
    this.active.push(e)
  }

  /** Everything gone (a new battle). */
  clear () {
    this.active = []
  }

  /** One GUI tick: the explosions run their commands. */
  tick () {
    this.time++
    if (this.time % Explosions.PASS === 0) this.active = this.active.filter((e) => e.list.tick(this.time))
  }

  /**
   * The bullets in flight (the server's: Bullets, where they are between its ticks) and the explosions as entities,
   * in the map's pixels.
   */
  show (bullets = []) {
    const shown = []
    for (const b of bullets) {
      const info = this.units[b.type]
      if (!info) continue
      // A rocket by its facing in sixteenths (nine pictures, mirrored for the west side), a bullet its one picture
      // (the next, a bigger one, for a shot of more than 15 damage: OpenDUNE's bulletIsBig)
      const p = info.displayMode === Explosions.ROCKET ? this.facings.rocket.pick(b.facing) : { offset: info.displayMode === 0 && b.damage > Explosions.BIG ? 1 : 0, flip: false }
      shown.push(['b' + b.id, { x: b.x, y: b.y, sheet: this.sprites.get(info.groundSpriteId + p.offset, { flip: p.flip }) }])
    }
    for (const e of this.active) if (e.sprite) shown.push([e.id, { x: e.x, y: e.y, sheet: this.sprites.get(e.sprite) }])
    this.roster.update(shown.filter(([id, t]) => t.sheet), (entity, t) => {
      entity.sheet = t.sheet
      entity.tile = [0, 0]
      entity.x = Math.round(t.x / 16)
      entity.y = Math.round(t.y / 16)
    })
  }
}
