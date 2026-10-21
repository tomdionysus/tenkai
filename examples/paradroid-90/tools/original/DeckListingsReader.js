// The things the decks list as the original's data holds them: four bytes an entry (its row, its column with the
// robot and variants bits, its type, its bits), read as they are asked for.

export class DeckListingsReader {
  /**
   * The entries of the original's memory, for DeckListings.
   * @param {Memory} data the original's memory
   */
  static entries (data) {
    return { of: (at) => ({ row: data.byte(at), column: data.byte(at + 1), type: data.byte(at + 2), bits: data.byte(at + 3) }) }
  }
}
