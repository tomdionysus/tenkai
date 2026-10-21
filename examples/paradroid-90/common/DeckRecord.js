// A deck's record in the ship's data: where its waypoints are, the first thing it lists (furniture and robots, four
// 8-bit numbers each, by row), its three lists of robots, its hum, and its name and note (texts). Places are places
// in the original's data.

// The record's places, each 32 bits measured from the record (the things listed from their own place)

export class DeckRecord {
  /** @param {object} values { at, waypoints, listed, lists, name, note, hum } (see `read`) */
  constructor ({ at, waypoints, listed, lists, name, note, hum }) {
    this.at = at
    this.waypoints = waypoints
    this.listed = listed
    this.lists = lists.slice()
    this.name = name
    this.note = note
    this.hum = hum
  }

  values () {
    return { at: this.at, waypoints: this.waypoints, listed: this.listed, lists: this.lists.slice(), name: this.name, note: this.note, hum: this.hum }
  }
}
