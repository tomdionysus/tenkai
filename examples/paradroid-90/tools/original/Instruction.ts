import { Operation } from './Operation.ts'

// One instruction of an object script, decoded: its place (scripts name their jumps and handlers by place), its
// operation, how many operands it has (the operation reads all three whatever the count, as the original's do) and
// their values (signed 16-bit numbers), whether it ends the object's turn, and the place of the next.

const ENDS_TURN = 0x8000
const OPERATION = 0x3fc
const COUNT = 3

export class Instruction {
  declare at: number
  declare head: number
  declare operation: number
  declare name: string | undefined
  declare count: number
  declare endsTurn: boolean
  declare a: number
  declare b: number
  declare c: number
  declare next: number

  /**
   * @param at its place
   * @param head its first 16-bit number (the operation, the count, the end of turn)
   * @param operands the three numbers after it, signed 16 bits each
   */
  constructor (at: number, head: number, [a, b, c]: number[]) {
    this.at = at
    this.head = head
    this.operation = (head & OPERATION) >> 2
    this.name = Operation.name(this.operation)
    this.count = head & COUNT
    this.endsTurn = (head & ENDS_TURN) !== 0
    this.a = a
    this.b = b
    this.c = c
    this.next = at + 2 + this.count * 2
  }

  /** Whether this is the instruction named (a loop's or a switch's marker, say). */
  is (name: string): boolean { return this.name === name && !this.endsTurn && this.count === 0 }
}
