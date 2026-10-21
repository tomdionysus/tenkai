// The memory lifted into the remake's concepts: byte ranges of the original's memory the byte comparison leaves to the
// census, and that the remake must not read, each named for what it holds; with the transfer board, the contact
// strips and the texts the game writes into, whose lengths their classes give.

import { OriginalPlayer } from './OriginalPlayer.ts'
import { OriginalDeck } from './OriginalDeck.ts'
import { OriginalFurniture } from './OriginalFurniture.ts'
import { TransferBoard } from '../../common/TransferBoard.ts'
import { ContactStrips } from './ContactStrips.ts'
import { OriginalTexts } from './OriginalTexts.ts'

const PLAYER_RECORD = 0x2e0a8
const LIFTED = Object.freeze({
  random: [0x21c6, 0x22ce],
  playerRecord: [PLAYER_RECORD, PLAYER_RECORD + OriginalPlayer.SIZE],
  flags: [0x12cc, 0x12d0],
  passClock: [0x1276, 0x1278],
  stickAndFire: [0x127c, 0x1288],
  stickAngle: [0x128a, 0x128c],
  // the mobs' places: the heap, the lists and the cursor, the count, the bands, the transfer screen, the slots, the
  // marked mobs
  heap: [0x101c, 0x1048],
  objectLists: [0x197a, 0x198e],
  objectCount: [0x1992, 0x1994],
  bands: [0x19ca, 0x1a0a],
  transferScreen: [0x1c16, 0x1c1a],
  slots: [0x2e136, 0x2e1b6],
  marked: [0x2edbe, 0x2edca],
  // the overlay table (the map itself is in slow memory, not compared byte by byte)
  overlays: [0x56f8, OriginalDeck.OVERLAYS_END],
  // the ship: the stream header, the ship record and the deck's lists, names and notes, tables, the counts and
  // clock, the decks shown, the waypoint count, the palette
  deckStreams: [0x10e0, 0x115c],
  shipRecord: [0x1168, 0x1186],
  deckNames: [0x1192, 0x1212],
  shipTables: [0x1216, 0x122e],
  robotCounts: [0x1230, 0x1256],
  decksShown: [0x126c, 0x1272],
  shipPalette: [0x1274, 0x1276],
  // the view, the fade, the palettes
  view: [0x1256, 0x126c],
  fade: [0x1994, 0x19a0],
  palettes: [0x1092, 0x10a2],
  // the text cursor
  textWaves: [0x1c78, 0x1eb4],
  textFont: [0x1eb8, 0x1ebc],
  textCursor: [0x1ec0, 0x1ed2],
  // the transfer game: its words, the sides, the blink
  transferWords: [0x1bfc, 0x1c16],
  transferSides: [0x1c1a, 0x1c4e],
  transferBlink: [0x34ce8, 0x34cea],
  // the consoles, the high score ring
  consoleChoice: [0x122e, 0x1230],
  letterAt: [0x1c4e, 0x1c50],
  letterShown: [0x1c52, 0x1c53],
  robotConsole: [0x1c54, 0x1c68],
  hiScores: [0x32ba2, 0x32c08],
  // what the scripts share, the flow's words
  testResult: [0x1bfa, 0x1bfc],
  sharedContacts: [0x1968, 0x196a],
  lastPick: [0x30876, 0x30878],
  alarmCountdown: [0x319a6, 0x319a8],
  objectScriptKept: [0x2f8da, 0x2f8de],
  childScriptKept: [0x2f612, 0x2f616],
  startWanted: [0x1278, 0x127a],
  framesPerWait: [0x10aa, 0x10ac],
  // what the title leaves for a game: the ships, the input device, the first ship's record
  shipCount: [0x1272, 0x1274],
  inputDevice: [0x127a, 0x127c],
  firstShip: [0x12d0, 0x12d4],
  // the map decoder's scratch (its pointers and bit reader), read only while it decodes: not the game's state
  deckDecoder: [0x10d4, 0x10e0],
  bitReader: [0xa9e0, 0xa9e8],
  // the furniture groups' lists and records
  groupLists: [0x10c4, 0x10d0],
  groups: [OriginalFurniture.START, OriginalFurniture.END],
  // the original's display bookkeeping (its screens, colour bar lists and restore lists): the clients draw for
  // themselves
  screens: [0x105a, 0x107a],
  drawScreens: [0x196a, 0x1976],
  restoreLists: [0x19be, 0x19ca],
  // the music's words
  music: [0x1fb8, 0x1fbf],
  // the original's pointer to the player's record, and the margin before the contact strips: nothing reads them
  playerPointer: [0x19b6, 0x19ba],
  stripsMargin: [0x2e1b6, 0x2e1f6]
})
// Where the transfer board and the contact strips begin
const TRANSFER_BOARD = 0x31b9a
const CONTACTS_ACROSS = 0x2e1f6
const CONTACTS_DOWN = 0x2e3b6
const LONG = 4

export class LiftedRegions {
  /** Every range, [from, to) each: fresh pairs each time, so no caller can change the table. */
  static get all (): [number, number][] {
    return [...Object.values(LIFTED).map(([from, to]): [number, number] => [from, to]),
      [TRANSFER_BOARD, TRANSFER_BOARD + TransferBoard.CELLS * 2],
      [CONTACTS_ACROSS, CONTACTS_ACROSS + ContactStrips.ACROSS * LONG], [CONTACTS_DOWN, CONTACTS_DOWN + ContactStrips.DOWN * LONG],
      ...OriginalTexts.SPANS]
  }

  /** Whether any of a span of bytes [from, to) is lifted. */
  static overlaps (from: number, to: number): boolean {
    return LiftedRegions.all.some(([a, b]) => to > a && from < b)
  }
}
