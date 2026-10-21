// The things the decks list as the original's data holds them: four bytes an entry (its row, its column with the
// robot and variants bits, its type, its bits), read as they are asked for.

import type { Memory } from './Memory.ts'
import type { ListedEntries } from '../../common/DeckListings.ts'

export class DeckListingsReader {
  /**
   * The entries of the original's memory, for DeckListings.
   * @param data the original's memory
   */
  static entries (data: Memory): ListedEntries {
    return { of: (at: number) => ({ row: data.byte(at), column: data.byte(at + 1), type: data.byte(at + 2), bits: data.byte(at + 3) }) }
  }
}
