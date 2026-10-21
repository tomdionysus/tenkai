// Shapes only the server's game sees.

import type { Asteroid } from './Asteroid.ts'
import type { Colony } from './Colony.ts'

/** A ship an alien colony's slot is building: its code and the days left (`extra` past the colony's slots). */
export interface AlienShipSlot {
  code: number
  days: number
  extra?: boolean
}

/** An alien colony: the timers and ship slots Aliens.timers gives each. */
export type AlienColony = Colony & {
  sleep: number
  nextPlan: number
  fleetTimer: number
  missileTimer: number
  colonyTimer: number
  slotsBuilding: (AlienShipSlot | null)[]
}

/** An asteroid with an alien colony on it. */
export type AlienSettled = Asteroid & { colony: AlienColony }
