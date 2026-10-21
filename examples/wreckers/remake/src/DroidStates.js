// A droid's states (notes/droids.md), the low five bits of its entity's state byte, shared by the droids
// (src/Droids.js) and their lift queue (src/DroidLift.js).

export const DroidStates = Object.freeze({
  MOVING: 0,
  STANDBY: 1,
  RETREAT: 2,
  SHUTDOWN: 3,
  DESTROYED: 4,
  RIDING: 5,
  QUEUE: 6,
  BUILT: 7,
  FLOATING: 8,
  PATIENT: 9,
  OPERATING: 0x0a,
  TO_PAD: 0x0b,
  CHARGING: 0x0c,
  ROGUE: 0x11,
  // No droid in the slot
  FREE: 0xff
})
