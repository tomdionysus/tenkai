// The flow's own numbers: whether fire asked for a game to start (on the title), how many frames a wait lasts (the
// play's pace, the transfer game's choosing slower), and what the title leaves for a game: how many ships there
// are, the input device chosen, and the first ship's record (a place in the original's data). The numbers are 16 bits
// and wrap, as the original keeps them; the place is 32 bits.

import type { FlowStateValues } from '../../common/types.ts'

export class FlowState {
  declare startWanted: number
  declare framesPerWait: number
  declare shipCount: number
  declare inputDevice: number
  declare shipRecord: number

  /** @param values { startWanted, framesPerWait, shipCount, inputDevice, shipRecord } */
  constructor ({ startWanted = 0, framesPerWait = 0, shipCount = 0, inputDevice = 0, shipRecord = 0 }: Partial<FlowStateValues> = {}) {
    this.startWanted = startWanted & 0xffff
    this.framesPerWait = framesPerWait & 0xffff
    this.shipCount = shipCount & 0xffff
    this.inputDevice = inputDevice & 0xffff
    this.shipRecord = shipRecord >>> 0
  }

  values (): FlowStateValues {
    return { startWanted: this.startWanted, framesPerWait: this.framesPerWait, shipCount: this.shipCount, inputDevice: this.inputDevice, shipRecord: this.shipRecord }
  }

  /** What the census compares: not the frames a wait lasts, which the original's frame waits also set. */
  static census ({ startWanted, shipCount, inputDevice, shipRecord }: FlowStateValues): Omit<FlowStateValues, 'framesPerWait'> { return { startWanted, shipCount, inputDevice, shipRecord } }
}
