// The game on the server: a level, its players, and Blood's frame (30 a second): busy motions, events, the players'
// input and movement, the sprites. What the clients are told comes from here (see ../net/), and nothing of it is
// decided on a client.
import { processTouch } from './touch.ts'
import Level from './Level.ts'
import Player, { KEY } from './Player.ts'
import Triggers, { CMD, STAT, SECTOR_TYPE } from './triggers.ts'
import { approxDist, linkSectors } from './physics.ts'
import Seqs from './seq.ts'
import Combat from './combat.ts'
import Pickups from './pickups.ts'
import Weapons from './weapons.ts'
import Missiles from './missiles.ts'
import Dudes from './dudes.ts'
import Random from './random.ts'
import Things from './things.ts'
import Effects from './fx.ts'
import type { Resources } from './Level.ts'
import type { LevelSprite, SoundSource } from './types.ts'
import type { XSprite } from '../../formats/map.ts'
import type { BloodEvent } from '../../common/types.ts'
import type { TriggerEvent } from './triggers.ts'

/** A game's options: its map, kind (0 single, 1 co-op, 2 Bloodbath), skill (0 to 4), and for the checks a seed and a first frame */
export interface GameOptions {
  map: string
  gameType: number
  difficulty: number
  /** Whether the level's monsters are in it (default yes) */
  monsters?: boolean
  seed?: number
  frame?: number
}

/** A player start (Blood's ZONE): its place, facing and the player number it is for */
export interface StartZone {
  x: number
  y: number
  z: number
  sectnum: number
  ang: number
  number: number
}

/** A sprite burning: who set it alight, and its ticks left */
export interface Burning {
  sprite: LevelSprite
  source: LevelSprite | null
  ticks: number
}

/** An item taken in Bloodbath, to come back: when, and the sprite as it was */
export interface Respawn {
  at: number
  keep: LevelSprite
}

/** What a push found: a sector, a wall or a sprite, and its number */
type PushKind = 'sector' | 'wall' | 'sprite'

export const TICK_RATE = 30
export const CLOCK_PER_TICK = 4

export default class Game {
  declare res: Resources
  declare options: GameOptions
  declare level: Level
  declare random: Random
  /** Blood's 120 Hz clock */
  declare clock: number
  declare frame: number
  declare players: Array<Player | null>
  /** What happened this tick, for the clients: sounds, messages */
  declare events: BloodEvent[]
  declare changedSectors: Set<number>
  declare changedWalls: Set<number>
  declare secrets: { total: number, found: number }
  declare ended: { secret: boolean, frame: number } | null
  declare triggers: Triggers
  declare seqs: Seqs
  declare combat: Combat
  declare pickups: Pickups
  declare missiles: Missiles
  declare things: Things
  declare fx: Effects
  declare kills: number
  declare burning: Burning[]
  declare respawns: Respawn[]
  declare dudes: Dudes
  declare started: boolean
  declare starts: { single: StartZone[], bloodbath: StartZone[] }
  /** The status changes posted in the frame (actPostSprite), made at its end */
  declare posted?: Array<() => void>

  /**
   * @param options { map: 'e1m1', gameType: 0 single, 1 co-op, 2 Bloodbath; difficulty 0-4 }
   */
  constructor (res: Resources, options: Partial<GameOptions> = {}) {
    this.res = res
    this.options = Object.assign({ map: 'e1m1', gameType: 0, difficulty: 2 }, options)
    this.level = new Level(res, this.options.map)
    this.random = new Random(this.options.seed || ((Date.now() * 2654435761) >>> 0))
    this.clock = 0
    // Blood's gFrame: monsters think when (gFrame & 3) matches their sprite's (& 3); the original's ran 2 ahead of
    // its demo's tick count (fidelity/random.ts)
    this.frame = this.options.frame || 0
    this.players = []
    this.events = [] // what happened this tick, for the clients: sounds, messages
    this.changedSectors = new Set()
    this.changedWalls = new Set()
    this.secrets = { total: 0, found: 0 }
    this.ended = null
    this.triggers = new Triggers(this)
    this.seqs = new Seqs(this.level, res.seqs)
    this.filterSprites()
    if (this.options.monsters === false) for (const sp of this.level.sprites) if (sp.statnum === STAT.dude && sp.type >= 201 && sp.type < 300 && !(sp.type >= 231 && sp.type <= 238)) this.level.remove(sp)
    this.hideMarkers()
    linkSectors(this.level)
    this.takeStarts()
    this.triggers.init()
    this.combat = new Combat(this)
    this.pickups = new Pickups(this)
    this.missiles = new Missiles(this)
    this.things = new Things(this)
    this.fx = new Effects(this)
    // A sequence that removes its sprite when it ends (its flag 2: smoke, sparks): Blood's seqProcess kills the
    // sprite's events and deletes it there and then (BLOOD.EXE 0x53f01)
    this.seqs.onRemove = (sp) => {
      if (sp.statnum === STAT.fx) { this.fx.removeNow(sp); return }
      this.triggers.kill(sp.index, 3)
      this.level.remove(sp)
    }
    this.kills = 0
    this.burning = []
    this.respawns = []
    this.dudes = new Dudes(this)
    this.initGenerators()
    this.startSeqs()
    this.started = false
  }

  /**
   * The sprites this game has (Blood's dbInit): each extra says at which skills and in which kinds of game it is
   * left out (lSkill a bit a skill; lS single, lB Bloodbath, lC co-op)
   */
  filterSprites (): void {
    const level = this.level, skill = this.options.difficulty, type = this.options.gameType
    for (const s of level.sprites) {
      const x = level.x(s)
      if (!x || s.statnum >= 1024) continue
      if ((x.lSkill & (1 << skill)) || (x.lS && type === 0) || (x.lB && type === 2) || (x.lC && type === 1)) level.remove(s)
    }
  }

  /**
   * Blood's generators (types 700-708): on, they repeat every busyTime tenths of a second, give or take a random
   * data1 (Random2), sending their command and doing their thing: a drip of water or blood falls, a sound plays.
   * Started at load when their state is not their rest state (InitGenerator)
   */
  initGenerators (): void {
    const level = this.level
    for (const s of level.sprites) {
      if (s.statnum >= 1024 || s.type < 700 || s.type > 708) continue
      const x = level.x(s)
      if (!x) continue
      if (s.type === 700) s.cstat = (s.cstat & ~1) | 32768
      if (x.state !== x.restState && x.busyTime > 0) this.triggers.post(s.index, 3, Math.trunc(120 * (x.busyTime + this.random.Random2(x.data1)) / 10), 21)
    }
  }

  /** The sprite types the game itself handles when a channel or an event reaches them (Blood's OperateSprite) */
  operateSprite (s: LevelSprite, x: XSprite, event: TriggerEvent): boolean {
    // Gib objects (Blood's OperateSprite: the map's objects that break, the bits, the bodies, the head): off, on or
    // a toggle breaks them (actActivateGibObject), if their state changes
    // The exploder (Blood's kTrapExploder): on, its state (and so a wait later, off); anything else: it shows and
    // goes off (actExplodeSprite: a standard explosion, sequence 4, sound 304)
    if (s.type === 459) {
      if (event.cmd === CMD.on) this.triggers.setSpriteState(s, x, 1)
      else { s.cstat &= ~32768; this.things.explode(s, 1, s, { seq: 4, sound: 304, gib: false }) }
      return true
    }
    if (s.type === 416 || s.type === 417 || s.type === 425 || s.type === 426 || s.type === 427) {
      const state = event.cmd === CMD.off ? 0 : event.cmd === CMD.on ? 1 : x.state ^ 1
      if (this.triggers.setSpriteState(s, x, state)) this.things.activateGibObject(s, x)
      return true
    }
    if (s.type >= 700 && s.type <= 708) {
      if (event.cmd === 0) { this.triggers.setSpriteState(s, x, 0); return true }
      if (event.cmd === 21) { // kCmdRepeat
        if (s.type !== 700) this.generate(s, x)
        if (x.txID) this.triggers.send(s.index, 3, x.txID, x.command)
        if (x.busyTime > 0) this.triggers.post(s.index, 3, Math.trunc(120 * (this.random.Random2(x.data1) + x.busyTime) / 10), 21)
        return true
      }
      if (!x.state) { this.triggers.setSpriteState(s, x, 1); this.triggers.post(s.index, 3, 0, 21) }
      return true
    }
    // A dude (BLOOD.EXE 0x43a84): off, its state off (and so its events gone: a dying dude's bubbles); on (and 30,
    // 33, or a proximity while it is off), its state on and woken (aiActivateDude)
    if (s.statnum === STAT.dude && s.type >= 200 && s.type < 254) {
      const d = this.dudes && this.dudes.of(s)
      if (event.cmd === CMD.off) { this.triggers.setSpriteState(s, x, 0); return true }
      if (event.cmd === CMD.on || event.cmd === 30 || event.cmd === 33 || (event.cmd === 35 && !x.state)) {
        if (!x.state) this.triggers.setSpriteState(s, x, 1)
        if (d) d.activate()
      }
      return true
    }
    return false
  }

  /** Blood's ActivateGenerator */
  generate (s: LevelSprite, x: XSprite): void {
    if (s.type === 701 || s.type === 702) {
      const { bottom } = this.level.extents(s)
      this.missiles.drip(s, bottom, s.type === 702)
    } else if (s.type === 706 || s.type === 707) {
      // Bubbles (Blood's ActivateGenerator: an effect, one or a cluster, at the sprite's top)
      const { top } = this.level.extents(s)
      this.fx.spawn(s.type === 706 ? 23 : 26, s.sectnum, s.x, s.y, top, 0)
    } else if (s.type === 708) this.sound(s, x.data2)
  }

  /** Sprites that show a sequence from the start (Blood's seqSpawn at load for things that animate by sequence) */
  startSeqs (): void {}

  /** Blood hides its markers and the sprites only the editor shows when a level loads */
  hideMarkers (): void {
    for (const s of this.level.sprites) {
      if (s.statnum === STAT.marker || s.statnum === STAT.pathMarker || (s.type >= 1 && s.type <= 15)) s.cstat |= 32768
      // The exploder trap (459) is unseen until it goes off (Blood's actInit)
      // (Blood's actInit: its wait at least one, its state off: switched on, it goes off a wait later)
      if (s.type === 459) {
        s.cstat |= 32768; s.cstat &= ~1
        const x = this.level.x(s)
        if (x) { if (x.waitTime <= 0) x.waitTime = 1; x.state = 0 }
      }
    }
  }

  /** Blood keeps the start markers as zones and deletes the sprites (warpInit) */
  takeStarts (): void {
    const level = this.level
    this.starts = { single: [], bloodbath: [] }
    for (const s of level.sprites) {
      const x = level.x(s)
      if (s.statnum >= 1024 || !x || (s.type !== 1 && s.type !== 2)) continue
      const zone: StartZone = { x: s.x, y: s.y, z: s.z, sectnum: s.sectnum, ang: s.ang, number: x.data1 }
      ;(s.type === 1 ? this.starts.single : this.starts.bloodbath).push(zone)
      level.remove(s)
    }
  }

  /** A player joins: at the start for their number (a Bloodbath start in Bloodbath) */
  addPlayer (number = this.players.length): Player {
    const level = this.level
    const starts = this.options.gameType === 2 ? this.starts.bloodbath : this.starts.single
    let start = starts.find((s) => s.number === number) || starts[number % Math.max(1, starts.length)]
    // In Bloodbath a random start, away from the others if one is (Blood's playerStart picks at random)
    if (this.options.gameType === 2 && starts.length) {
      const clear = starts.filter((z) => !this.players.some((p) => p && p.health > 0 && approxDist(p.sprite.x - z.x, p.sprite.y - z.y) < 1024))
      const from = clear.length ? clear : starts
      start = from[this.random.Random(from.length)]
    }
    const s = level.spawn(start.sectnum, start.x, start.y, start.z, STAT.dude, { cstat: 385, picnum: 3870, pal: 11 + (number & 3), clipdist: 48, xrepeat: 39, yrepeat: 37, ang: start.ang, type: 231 + number, shade: -8, flags: 15 })
    const fz = level.engine.getflorzofslope(s.sectnum, s.x, s.y)
    s.z += fz - level.extents(s).bottom
    const p = new Player(level, s, number)
    p.game = this
    p.hitWall = (nWall) => this.wallBump(p, nWall)
    p.weaponState = new Weapons(this, p)
    p.start = start
    p.seqs = this.seqs
    this.seqs.spawn(s, p.seqBase)
    this.players[number] = p
    this.triggers.relisten()
    return p
  }

  /** A player leaves: their body goes */
  removePlayer (number: number): void {
    const p = this.players[number]
    if (!p) return
    this.seqs.kill(p.sprite)
    this.level.remove(p.sprite)
    this.players[number] = null
  }

  /** The level after this one, by BLOOD.INI's EndingA (normal) and EndingB (secret), in the same episode */
  nextMap (): string | null {
    const info = this.level.info
    const n = Number(this.ended && this.ended.secret ? info.endingb : info.endinga)
    const episode = this.level.name.match(/^e(\d+)m/)
    if (!n || !episode) return null
    const name = 'e' + episode[1] + 'm' + n
    return this.res.ini[name] ? name : null
  }

  playerOf (sprite: LevelSprite): Player | null { return this.players.find((p) => p && p.sprite === sprite) || null }

  /** One frame of the game (Blood's ProcessFrame), with each player's input for it */
  /** Blood's actPostSprite: `f` changes a sprite's status at the frame's end, so the frame's lists keep it */
  postSprite (f: () => void): void { (this.posted ||= []).push(f) }

  tick (): void {
    if (!this.posted) this.posted = []
    if (!this.started) { this.triggers.start(this.options.gameType); this.started = true }
    this.events = []
    // Blood's CalcGameChecksum every eight frames (the network's sync check), whose first word is a draw of the
    // game's rand(): the original's draws match the remake's only with it (fidelity/randlog.ts)
    if ((this.frame & 7) === 0) this.random.rand()
    // Blood's ProcessFrame: the players' input and weapons first, then the busy sectors, the events, the sequences,
    // then the sprites (actProcessSprites): things, missiles, explosions, the dudes' moves (the players' after),
    // the dudes' minds (aiProcessDudes), the effects
    for (const p of this.players) if (p) this.playerTick(p)
    this.triggers.processBusy()
    this.triggers.processEvents()
    this.seqs.process(CLOCK_PER_TICK)
    this.things.tick()
    this.missiles.tick()
    this.things.explosionsTick()
    // (a player under water: its bubbles thin, Blood's dudes loop at 0x34575)
    // (Blood's first dude loop, at 0x34356: each dude's touches, ProcessTouchObjects, what its last move met before any
    // dude moves again, server/game/touch.ts; a player's own part first, its air, its bubbles, Player.dudeLoop)
    for (const d of this.dudes.list.slice()) if (d.sprite.statnum === STAT.dude && d.x.health > 0) processTouch(this, d)
    for (const p of this.players) if (p && p.health > 0) { p.dudeLoop(); processTouch(this, p) }
    // (the dudes in their list's order, Blood's headspritestat: the map's monsters first, then the players, whose
    // sprites came after: a zombie meets the player where the last tick left it, BLOOD000 at tick 697)
    this.dudes.move()
    for (const p of this.players) if (p) this.playerMove(p)
    for (const p of this.players) if (p && p.health > 0) this.pickups.check(p)
    this.dudes.think()
    this.fx.process()
    // Blood's actPostProcess: the status changes posted in the frame (actPostSprite), made at its end
    for (const f of this.posted.splice(0)) f()
    this.burn()
    this.respawnItems()
    this.frame++
    this.clock += CLOCK_PER_TICK
  }

  playerTick (p: Player): void {
    // The input a client holds, with the presses it made since the last tick (Session.input latches them)
    if (p.held) {
      const l = p.latched || { buttons: 0, keys: 0, use: 0, newWeapon: 0 }
      // Blood's key flags (the action, the pack's keys and the like) and its use flags are events, one a press, as
      // its own input sends them (a demo's are so already): a key a client holds counts on the tick it went down
      const keys = p.held.keys | (l.keys || 0), use = p.held.use | (l.use || 0)
      const pressedKeys = keys & ~(p.keysHeld || 0), pressedUse = use & ~(p.useHeld || 0)
      p.keysHeld = p.held.keys
      p.useHeld = p.held.use
      p.input = Object.assign({}, p.held, { buttons: p.held.buttons | (l.buttons || 0), keys: pressedKeys, use: pressedUse, newWeapon: p.held.newWeapon || l.newWeapon || 0 })
      p.latched = { buttons: 0, keys: 0, use: 0, newWeapon: 0 }
    }
    p.tick(p.input)
    if (p.input.keys & KEY.action) this.action(p)
  }

  /** A player's move for the tick, and the sectors it leaves and enters */
  playerMove (p: Player): void {
    const before = p.sprite.sectnum
    p.changedSector = null
    p.move()
    // (the move sets it, which the type system cannot see through the call)
    const changed = p.changedSector as { from: number, to: number } | null
    if (changed) this.sectorChange(p.sprite, changed.from, changed.to, p)
    else if (p.sprite.sectnum !== before) this.sectorChange(p.sprite, before, p.sprite.sectnum, p)
  }

  /** Blood's sector exit and enter triggers, as a dude crosses into another sector */
  sectorChange (s: LevelSprite, from: number, to: number, player?: Player): void {
    const level = this.level
    const xf = from >= 0 ? level.xs(from) : null
    if (xf && xf.exit && (player || !xf.dudeLockout)) this.triggers.triggerSector(from, CMD.sectorExit)
    const xt = to >= 0 ? level.xs(to) : null
    if (xt && xt.enter && (player || !xt.dudeLockout)) {
      if (level.sectors[to].type === SECTOR_TYPE.teleport) xt.data = player ? s.index : -1
      this.triggers.triggerSector(to, CMD.sectorEnter)
    }
  }

  /**
   * A player ran into a wall: a sector beyond it that opens by being pushed against (wallPush, as E1M1's gate) is
   * triggered, unless it needs a key or is moving (found from the original: its gate turns two ticks after the
   * player first meets it, and the player's further bumps do not turn it back)
   */
  wallBump (p: Player, nWall: number): void {
    const w = this.level.walls[nWall]
    if (w.nextsector < 0) return
    const x = this.level.xs(w.nextsector)
    if (x && x.wallPush && !x.key && !(x.busy & 0xffff)) this.triggers.triggerSector(w.nextsector, CMD.sectorPush)
  }

  /**
   * The action key: Blood's ActionScan, as ProcessInput (BLOOD.EXE 0x3c1f4) has it inline. A hitscan (Blood's
   * HitScan, range 128, mask 0x10000040) from the eye along the facing and the view's slope; within 64 units: a
   * sprite with a push trigger is pushed, a dude shoved by its mass first; a wall with one is pushed, else the sector
   * beyond it if it opens by a push on its walls (wallPush, as a secret door); a floor or ceiling, its sector by its
   * push. Failing those, the sector the player stands in, by its push. A sector or sprite gets command 30, a wall 50
   */
  action (p: Player): void {
    const level = this.level, s = p.sprite, trig = level.trig, engine = level.engine
    const dx = trig.Cos(s.ang) >> 16, dy = trig.Sin(s.ang) >> 16, dz = p.slope()
    const cstat = s.cstat
    s.cstat &= ~256
    const goal = { x: s.x + Math.floor((128 << 4) * trig.Cos(s.ang) / 2 ** 30), y: s.y + Math.floor((128 << 4) * trig.Sin(s.ang) / 2 ** 30) }
    const h = engine.hitscan(s.x, s.y, p.zView, s.sectnum, dx, dy, dz << 4, 0x10000040, goal)
    s.cstat = cstat
    const kind = this.combat.hitType(h, p.zView)
    const found = ((): [PushKind, number] | null => {
      if ((approxDist(s.x - h.x, s.y - h.y) >> 4) < 64) {
        if (kind === 3) {
          const t = level.sprites[h.sprite], x = level.x(t)
          if (x && x.push) return ['sprite', h.sprite]
          if (t.statnum === STAT.dude) {
            const mass = (this.res.tables.dudeInfo[t.type] || { mass: 0 }).mass
            if (mass > 0) {
              const k = Math.trunc((0xccccc << 8) / mass)
              t.xvel += Math.floor(dx * k / 65536)
              t.yvel += Math.floor(dy * k / 65536)
              t.zvel += Math.floor(dz * k / 65536)
            }
            if (x && x.push && !x.state && !x.isTriggered) this.triggers.triggerSprite(h.sprite, CMD.spritePush)
          }
        } else if (kind === 0 || kind === 4) {
          const xw = level.xw(h.wall)
          if (xw && xw.push) return ['wall', h.wall]
          const next = level.walls[h.wall].nextsector
          if (next >= 0) { const xs = level.xs(next); if (xs && xs.wallPush) return ['sector', next] }
        } else if (kind === 1 || kind === 2) {
          const xs = level.xs(h.sect)
          if (xs && xs.push) return ['sector', h.sect]
        }
      }
      const xs = level.xs(s.sectnum)
      return xs && xs.push ? ['sector', s.sectnum] : null
    })()
    if (found) this.push(p, found[0], found[1])
  }

  /** The push: a locked object says so (3062); one that needs a key the player lacks says so (3063); else triggered */
  push (p: Player, kind: PushKind, i: number): void {
    const level = this.level
    const x = kind === 'sector' ? level.xs(i) : kind === 'wall' ? level.xw(i) : level.x(level.sprites[i])
    // (what a push finds has its extra: the action takes no other)
    if (!x) return
    if (x.locked && kind !== 'sprite') {
      this.message(p, 'It\'s locked')
      this.sound(p.sprite, 3062)
    }
    if (x.key && !p.keys[x.key]) {
      this.message(p, 'That requires a key.')
      this.sound(p.sprite, 3063)
      return
    }
    if (kind === 'sector') this.triggers.triggerSector(i, CMD.spritePush)
    else if (kind === 'wall') this.triggers.triggerWall(i, CMD.wallPush)
    else this.triggers.triggerSprite(i, CMD.spritePush)
  }

  /** A player back after dying: at a start, with the pitchfork */
  respawn (p: Player): Player {
    const number = p.number
    this.removePlayer(number)
    const np = this.addPlayer(number)
    np.name = p.name
    np.deaths = p.deaths
    np.frags = p.frags
    np.kills = p.kills
    np.input = p.input
    return np
  }

  // --- burning, drops, items coming back ---
  /** A burning sprite put out (its xsprite's burnTime to 0: into water) */
  unburn (target: LevelSprite): void {
    const i = this.burning.findIndex((b) => b.sprite === target)
    if (i >= 0) this.burning.splice(i, 1)
  }

  burn (target?: LevelSprite, source: LevelSprite | null = null, ticks = 0): void {
    if (target) {
      const b = this.burning.find((b) => b.sprite === target)
      if (b) b.ticks = Math.max(b.ticks, ticks)
      else this.burning.push({ sprite: target, source, ticks })
      return
    }
    for (const b of this.burning.slice()) {
      if (--b.ticks <= 0 || b.sprite.statnum >= 1024) { this.burning.splice(this.burning.indexOf(b), 1); continue }
      if (this.frame % 8 === 0) this.combat.damage(b.source, b.sprite, 1, 2 << 4)
    }
  }

  /** A dude's drop (its xsprite's dropMsg: an item type) where it fell */
  drop (s: LevelSprite, type: number): void {
    const tables = this.res.tables
    const t = tables.weaponItems[type] || tables.ammoItems[type] || tables.items[type]
    if (!t || t.picnum <= 0) return
    const item = this.level.spawn(s.sectnum, s.x, s.y, s.z, STAT.item, { picnum: t.picnum, xrepeat: t.xrepeat, yrepeat: t.yrepeat, shade: t.shade, pal: t.pal, type, cstat: 0 })
    const fz = this.level.engine.getflorzofslope(item.sectnum, item.x, item.y)
    item.z = fz - (this.level.extents(item).bottom - item.z)
  }

  /**
   * A player's inventory thrown out as pickups when they die (the remake's own, for its multiplayer: v1.11 drops
   * nothing of a player's): each weapon held but the pitchfork as its pickup (with the ammo that comes with it),
   * the rest of the ammo as the pickups that hold it (the largest first), each pack item with store left, each
   * key. Flung from the body as the gibs are, flying and falling by the things' physics until they land, pickups
   * from then
   */
  dropInventory (p: Player): void {
    const tables = this.res.tables, drops: number[] = []
    const ammo = p.ammo.slice()
    for (let n = 2; n <= 10; n++) {
      if (!p.weapons[n]) continue
      const type = Object.keys(tables.weaponItems).find((k) => tables.weaponItems[Number(k)].weapon === n && tables.weaponItems[Number(k)].picnum > 0)
      if (!type) continue
      drops.push(Number(type))
      const w = tables.weaponItems[Number(type)]
      if (w.ammoType >= 0) ammo[w.ammoType] = Math.max(0, ammo[w.ammoType] - w.count)
    }
    const ammoItems = Object.entries(tables.ammoItems).filter(([k, v]) => v.ammoType < 255 && v.count > 0 && v.picnum > 0)
    ammo.forEach((amount, type) => {
      let left = amount
      const sizes = ammoItems.filter(([k, v]) => v.ammoType === type).sort((a, b) => b[1].count - a[1].count)
      if (!sizes.length) return
      for (const [k, v] of sizes) while (left >= v.count && drops.length < 24) { drops.push(Number(k)); left -= v.count }
      if (left > 0 && drops.length < 24) drops.push(Number(sizes[sizes.length - 1][0]))
    })
    for (const [type, info] of Object.entries(tables.items)) if (info.packSlot >= 0 && p.pack[info.packSlot] > 0 && drops.length < 24) drops.push(Number(type))
    for (let k = 1; k <= 6; k++) if (p.keys[k]) drops.push(99 + k)
    // (spread evenly round the body, from where it faces, each a little further and higher than the last: no draws
    // on the game's random numbers, which the original's demos account for every one of)
    drops.forEach((type, i) => this.throwItem(p.sprite, type, (p.sprite.ang + Math.trunc(2048 * i / drops.length)) & 2047, i % 3))
  }

  /** A pickup flung from a sprite's middle at an angle, `far` 0 to 2: a thing while it flies (Things.tick makes it a pickup once it lies still) */
  throwItem (s: LevelSprite, type: number, a: number, far = 1): void {
    const tables = this.res.tables, trig = this.level.trig
    const t = tables.weaponItems[type] || tables.ammoItems[type] || tables.items[type]
    if (!t || t.picnum <= 0 || s.sectnum < 0) return
    const { top, bottom } = this.level.extents(s)
    const item = this.level.spawn(s.sectnum, s.x, s.y, (top + bottom) >> 1, STAT.thing, { picnum: t.picnum, xrepeat: t.xrepeat, yrepeat: t.yrepeat, shade: t.shade, pal: t.pal, type, cstat: 0, clipdist: 16, flags: 3 })
    const v = 0x20000 + far * 0x18000
    item.xvel = Math.floor(v * trig.Cos(a & 2047) / 2 ** 30)
    item.yvel = Math.floor(v * trig.Sin(a & 2047) / 2 ** 30)
    item.zvel = -(0x40000 + far * 0x30000)
    item.dropped = true
    this.things.moving.set(item.index, { drop: true })
  }

  respawnLater (item: LevelSprite, seconds: number): void {
    const keep = Object.assign({}, item)
    this.level.remove(item)
    this.respawns.push({ at: this.frame + seconds * 30, keep })
  }

  respawnItems (): void {
    for (const r of this.respawns.slice()) {
      if (r.at > this.frame) continue
      const k = r.keep
      this.level.spawn(k.sectnum, k.x, k.y, k.z, STAT.item, { picnum: k.picnum, xrepeat: k.xrepeat, yrepeat: k.yrepeat, shade: k.shade, pal: k.pal, type: k.type, cstat: k.cstat, extra: k.extra })
      this.respawns.splice(this.respawns.indexOf(r), 1)
    }
  }

  effect (e: { x: number, y: number, z: number, sectnum: number, type: string }): void {
    const at = { x: e.x, y: e.y, z: e.z, sectnum: e.sectnum }
    if (at.sectnum >= 0) this.missiles.effect(at, e.type === 'blood' ? 59 : 44)
  }

  shake (p: Player, amount: number): void { p.shakeAmount = Math.max(p.shakeAmount, amount) }
  shakeNear (s: { x: number, y: number }, amount: number): void {
    for (const p of this.players) if (p && approxDist(p.sprite.x - s.x, p.sprite.y - s.y) < 0x2000) this.shake(p, amount)
  }

  // --- what the triggers call back ---
  changedSector (n: number): void { this.changedSectors.add(n) }
  changedSprite (s: LevelSprite): void {}
  sound (sprite: SoundSource | null, id: number, at?: { x: number, y: number, z: number }): void { if (id > 0) this.events.push({ type: 'sound', id, sprite: sprite ? sprite.index : -1, x: sprite ? sprite.x : at && at.x, y: sprite ? sprite.y : at && at.y, z: sprite ? sprite.z : at && at.z }) }
  sectorSound (nSector: number, state: number, ending: boolean): void {
    // A sector's sounds come from the sound sprites in it (type 709: data1 opening, data2 closing, data3 and data4 at the end)
    for (const i of this.level.engine.spritesIn(nSector)) {
      const s = this.level.sprites[i], x = this.level.x(s)
      if (s.type !== 709 || !x) continue
      const id = ending ? (state ? x.data3 : x.data4) : (state ? x.data2 : x.data1)
      this.sound(s, id)
    }
  }

  message (player: Player | null | undefined, text: string): void { if (text) this.events.push({ type: 'message', text, player: player === null ? -1 : (player && player.number) }) }
  endLevel (secret: boolean): void {
    if (this.ended) return
    this.ended = { secret, frame: this.frame }
    this.message(null, secret ? 'Secret level!' : 'Level complete')
    this.sound(null, 3008)
  }
  totalSecrets (n: number): void { this.secrets.total = n }
  /** Blood's CSecretMgr::Found: counted, and in single player one of two messages, chosen by a draw */
  secret (cmd: number): void {
    this.secrets.found++
    if ((this.options.gameType || 0) === 0) this.message(null, this.random.Random(2) ? 'You found a secret.' : 'A secret is revealed.')
  }
  breakWall (nWall: number): void {
    const w = this.level.walls[nWall]
    w.cstat &= ~(1 | 16 | 64 | 256)
    if (w.nextwall >= 0) this.level.walls[w.nextwall].cstat &= ~(1 | 16 | 64 | 256)
    this.changedWalls.add(nWall)
    this.sound(null, 1104, { x: w.x, y: w.y, z: this.level.sectors[this.sectorOfWall(nWall)].floorz })
  }

  sectorOfWall (nWall: number): number { return this.level.sectors.findIndex((s) => nWall >= s.wallptr && nWall < s.wallptr + s.wallnum) }
  distance (a: { x: number, y: number }, b: { x: number, y: number }): number { return approxDist(a.x - b.x, a.y - b.y) }
}
