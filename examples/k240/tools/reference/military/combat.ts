// Literal reference functions for ship combat, translated from the original (notes/military.md, "Combat between
// ships"). For comparing the remake's own classes against; never imported by the game.
//
// A ship here is { armour, hardpoints: [code or -1 x 6], alien, deflector, warpShield, warpPhase, disabled,
// fireCountdown, fired, dead }. `rand(n)` is the game's generator (0..n-1); `seed` is { byte } standing for the
// generator's state byte that target picking reads and bumps.

/** A ship in a space battle. */
export interface CombatShip {
  armour: number
  hardpoints: number[]
  alien: boolean
  deflector: boolean
  warpShield: boolean
  warpPhase: number
  disabled: boolean
  fireCountdown: number
  fired: boolean
  dead: boolean
}

/** The generator's state byte that target picking reads and bumps. */
export interface TargetSeed {
  byte: number
}

/** The race's damages of its three space weapons. */
export interface AlienDamage {
  laser: number
  photon: number
  plasma: number
}

/** What a weapon did, for comparing. */
export interface ShotLog {
  code: number
  target: CombatShip
  damage?: number
}

// The per-pass countdown (F_c15520 / F_c156fc / F_c159b6): returns true when the ship fires this pass.
export function fireCountdown (ship: CombatShip): boolean {
  ship.fireCountdown = ((ship.fireCountdown - 1) << 24) >> 24
  if (ship.fireCountdown > 0) return false
  if (ship.fireCountdown === 0) return true
  if (ship.fireCountdown === -7) {
    ship.fireCountdown = 16
    ship.fired = false
  }
  return false
}

// F_c197e4 / F_c19792: walk the enemy list (seed >> 4) nodes from its head, wrapping at the end; bump the seed by 7.
export function pickTarget (enemies: CombatShip[], seed: TargetSeed): CombatShip | null {
  if (enemies.length === 0) return null
  let n = seed.byte >> 4
  seed.byte = (seed.byte + 7) & 0xff
  let i = 0
  if (enemies.length === 1) return enemies[0]
  for (;;) {
    n -= 1
    if (n < 0) return enemies[i]
    i += 1
    if (i >= enemies.length) i = 0
  }
}

// A hit of `damage` on `target`; alienShot: fired by the aliens (only then does the warp shield count).
export function hit (target: CombatShip, damage: number, alienShot: boolean): number {
  let d = damage
  if (target.deflector) d >>= 1
  if (alienShot && target.warpShield) d = 1
  target.armour -= d
  if (target.armour <= 0) target.dead = true
  return d
}

// The space-battle weapons, by hardpoint code; alienDamage: the race's { laser, photon, plasma }.
// Returns a log of what happened, for comparing.
export function fire (ship: CombatShip, enemies: CombatShip[], rand: (n: number) => number, seed: TargetSeed, alienDamage: AlienDamage): ShotLog[] {
  const log: ShotLog[] = []
  ship.fired = false
  for (const code of ship.hardpoints) {
    if (code < 0) continue
    if (!ship.alien && code >= 11) continue
    if (ship.alien && code >= 16) continue
    switch (code) {
      case 5: case 6: case 7: { // laser, photon, plasma
        const damage = ship.alien
          ? (code === 5 ? alienDamage.laser : code === 6 ? alienDamage.photon : alienDamage.plasma)
          : (code === 5 ? 2 : code === 6 ? 8 : 5)
        if (rand(10) >= 3) break
        const t = pickTarget(enemies, seed)
        if (!t) break
        ship.fired = true
        log.push({ code, target: t, damage: hit(t, damage, ship.alien) })
        break
      }
      case 8: { // static inducer
        if (rand(10) !== 0) break
        const t = pickTarget(enemies, seed)
        if (!t) break
        ship.fired = true
        hit(t, 0, ship.alien)
        t.disabled = true
        t.fireCountdown = 100
        log.push({ code, target: t })
        break
      }
      case 9: { // warp generator: on for 3 cycles, off for 2
        ship.warpPhase -= 1
        if (ship.warpPhase < 0) {
          ship.warpShield = !ship.warpShield
          ship.warpPhase = ship.warpShield ? 2 : 1
        }
        break
      }
      case 10: ship.deflector = true; break
      default: break // surface weapons and the aliens' specials: not in a space battle
    }
  }
  return log
}
