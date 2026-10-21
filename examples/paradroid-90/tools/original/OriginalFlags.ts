// The game's four flag bytes where the original keeps them (see Flags).

import { OriginalPart } from './OriginalPart.ts'

const BYTES = 4

export class OriginalFlags extends OriginalPart {
  read (): number[] {
    const at = this.at('gameFlags')
    return Array.from({ length: BYTES }, (_, i) => this.memory.byte(at + i))
  }

  write (bytes: number[]): void {
    bytes.forEach((b, i) => this.memory.setByte(this.at('gameFlags') + i, b))
  }
}
