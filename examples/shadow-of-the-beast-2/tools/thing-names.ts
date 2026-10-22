// The names the remake gives the things drawn as sprites (the sprite object's entries) and the items, for
// tools/objects.ts to write into data/objects/<place>.json and data/items.json. An entry not named here gets a
// placeholder (thing-<n>) until the place's things are written as classes (src/things/), when its name is given
// here; the definitions the creatures start are named with the creatures (tools/creature-names.ts, `things`).

export interface PlaceThingNames {
  /** A place entry by its index in the place's table */
  entries?: Record<number, string>
}

/** The items by number (notes/objects.md: what each does in the hero's hand) */
export const ITEM_NAMES: Record<number, string> = {
  1: 'mace',
  2: 'blades',
  3: 'item-3',
  4: 'potion-35',
  5: 'item-5',
  6: 'potion-46-a',
  7: 'old-mans-ring',
  8: 'potion-40-a',
  9: 'potion-46-b',
  10: 'item-10',
  11: 'item-11',
  12: 'item-12',
  13: 'potion-40-b',
  14: 'arrows',
  15: 'item-15',
  16: 'ring',
  17: 'potion-46-c',
  18: 'item-18',
  19: 'item-19',
  20: 'potion-46-d'
}

export const NAMES: Record<string, PlaceThingNames> = {}
