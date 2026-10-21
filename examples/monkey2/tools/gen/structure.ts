// Recover structured control flow from decoded SCUMM instructions.
//
// The general method is Ramsey's "Beyond Relooper" (2022): build the control-flow graph, compute dominators,
// and emit each node with the nodes it dominates nested inside it. A loop header becomes a labelled loop; a
// node reached along two or more forward edges (a "merge node") gets a labelled block ending just before it,
// so jumps to it are breaks. This structures any reducible graph, which every script compiled from SCUMM's
// structured language is.
//
// Cutscene overrides are carved out first: the code between beginOverride and the point an aborted cutscene
// resumes at becomes a region of its own, emitted as a try block the abort throws out of.
//
// Output nodes:
//   { t: 'ins', ins }  { t: 'yield' }  { t: 'return' }
//   { t: 'if', cond, then: [...], else: [...] }
//   { t: 'loop', label, body: [...] }   while (true), continued by `continue label`
//   { t: 'block', label, body: [...] }  left by `break label`
//   { t: 'break', label }  { t: 'continue', label }
//   { t: 'override', label, body: [...] }  a try block; `break label` leaves it normally
import type { Cond, Instruction, PlainIns } from './decode.ts'

/** A structured statement. `while` and `bare` come from simplify.ts; a label of null is one nothing names. */
export type Node =
  | { t: 'ins', ins: PlainIns }
  | { t: 'yield' }
  | { t: 'return' }
  | { t: 'if', cond: Cond, then: Node[], else: Node[] }
  | { t: 'loop', label: string | null, body: Node[] }
  | { t: 'while', label: string | null, cond: Cond, body: Node[] }
  | { t: 'block', label: string, body: Node[] }
  | { t: 'break', label: string }
  | { t: 'continue', label: string, bare?: boolean }
  | { t: 'override', label: string, body: Node[] }

/** An override region carved out of a run: its structured body, and where it jumps outside itself. */
interface Region {
  k: 'region'
  at: number
  end: number
  label: string
  body: Node[]
  outside: number[]
  target?: undefined
}

/** Where a region's jumps to its resume address go: `break label`. */
interface Exit {
  at: number
  label: string
}

/** How a basic block ends. */
type Term =
  | { k: 'if', cond: Cond, then: number, else: number }
  | { k: 'goto', to: number }
  | { k: 'return' }
  | { k: 'exit' }

/** A basic block of the control-flow graph, with what the dominator analysis finds out about it. */
interface CfgBlock {
  at: number
  body: Node[]
  term: Term | null
  succ: CfgBlock[]
  regionExits?: number[]
  isEnd?: boolean
  /** Its place in reverse postorder, its predecessors and the blocks it immediately dominates: set for reachable blocks */
  rpo: number
  preds: CfgBlock[]
  idom?: CfgBlock | null
  children: CfgBlock[]
  isLoopHeader?: boolean
  isMerge?: boolean
}

/** Where tree emission is: the loops and merge points around it. */
type Context = Array<{ loop: CfgBlock } | { follow: CfgBlock }>

class Unstructured extends Error {}

/**
 * Merge short-circuit conditions: consecutive conditional jumps to one label, with nothing jumping between
 * them, are one condition joined by &&.
 */
function mergeConditions (list: Instruction[]): Instruction[] {
  var labelled = new Set(list.filter((ins) => ins.target !== undefined).map((ins) => ins.target))
  var out: Instruction[] = []
  for (var ins of list) {
    var prev = out[out.length - 1]
    if (prev && prev.k === 'if' && ins.k === 'if' && prev.target === ins.target && !labelled.has(ins.at)) {
      out[out.length - 1] = Object.assign({}, prev, { cond: { k: 'and', a: prev.cond, b: ins.cond }, end: ins.end })
    } else {
      out.push(ins)
    }
  }
  return out
}

/** Structure a whole script: its instructions, and the address just past its end. */
function structure (list: Instruction[], endAt: number): Node[] {
  return structureRange(mergeConditions(list), endAt, null)
}

/**
 * Structure a run of instructions. `exit`, inside an override region, is the address the region resumes at:
 * jumps there leave the region by `break exit.label`.
 */
function structureRange (list: Instruction[], endAt: number, exit: Exit | null): Node[] {
  // Carve override regions into single nodes
  var items: Array<Instruction | Region> = []
  for (var i = 0; i < list.length; i++) {
    var ins = list[i]
    if (ins.k === 'override') {
      var ti = list.findIndex((x) => x.at === ins.target)
      if (ti < 0 && ins.target !== endAt) throw new Unstructured('override resumes at ' + ins.target + ', not an instruction')
      if (ti < 0) ti = list.length
      if (ti <= i) throw new Unstructured('override resumes backwards at ' + ins.at)
      var label = 'override' + ins.at
      var inner = list.slice(i + 1, ti)
      var body = structureRange(inner, ins.target, { at: ins.target, label })
      items.push({ k: 'region', at: ins.at, end: ins.target, label, body, outside: exitsOf(inner, ins.target) })
      i = ti - 1
    } else {
      items.push(ins)
    }
  }
  return relooper(items, endAt, exit)
}

// Addresses a region's instructions jump to outside itself, other than where it resumes
function exitsOf (inner: Instruction[], resume: number): number[] {
  if (!inner.length) return []
  var lo = inner[0].at
  var hi = resume
  var out = new Set<number>()
  for (var ins of inner) {
    if (ins.target !== undefined && (ins.target < lo || ins.target > hi) && ins.k !== 'override') out.add(ins.target)
  }
  return [...out]
}

function relooper (items: Array<Instruction | Region>, endAt: number, exit: Exit | null): Node[] {
  if (!items.length) return []
  // Basic blocks: start at the first item, at jump targets, and after anything that jumps
  var targets = new Set<number>()
  for (var it of items) {
    if (it.target !== undefined && it.k !== 'override') targets.add(it.target)
    if (it.k === 'region') it.outside.forEach((t) => targets.add(t))
  }
  var blocks: CfgBlock[] = []
  var byAt = new Map<number, CfgBlock>()
  var cur: CfgBlock | null = null
  for (var i = 0; i < items.length; i++) {
    var item = items[i]
    if (!cur || targets.has(item.at)) {
      cur = { at: item.at, body: [], term: null, succ: [], rpo: 0, preds: [], children: [] }
      blocks.push(cur)
      byAt.set(item.at, cur)
    }
    var nextAt = i + 1 < items.length ? items[i + 1].at : endAt
    if (item.k === 'if') {
      // unless (cond) goto target: cond holds, fall through; otherwise jump
      cur.term = { k: 'if', cond: item.cond, then: nextAt, else: item.target }
      cur = null
    } else if (item.k === 'goto') {
      cur.term = { k: 'goto', to: item.target }
      cur = null
    } else if (item.k === 'end') {
      cur.term = { k: 'return' }
      cur = null
    } else if (item.k === 'region') {
      cur.body.push({ t: 'override', label: item.label, body: item.body })
      cur.term = { k: 'goto', to: item.end }
      cur.regionExits = item.outside
      cur = null
    } else {
      cur.body.push(item.k === 'yield' ? { t: 'yield' } : { t: 'ins', ins: item as PlainIns })
      if (targets.has(nextAt)) {
        cur.term = { k: 'goto', to: nextAt }
        cur = null
      }
    }
  }
  if (cur && !cur.term) cur.term = { k: 'goto', to: endAt }

  // The end of the run is a pseudo-node: returning, or leaving an override region
  var END: CfgBlock = { at: endAt, body: [], term: { k: 'exit' }, succ: [], isEnd: true, rpo: 0, preds: [], children: [] }
  blocks.push(END)
  byAt.set(endAt, END)
  var node = (at: number): CfgBlock => {
    var b = byAt.get(at)
    if (!b) throw new Unstructured('jump to ' + at + ' is not the start of a block')
    return b
  }
  for (var b of blocks) {
    var term = b.term as Term
    if (term.k === 'if') b.succ = [node(term.then), node(term.else)]
    else if (term.k === 'goto') b.succ = [node(term.to)]
    if (b.regionExits && b.regionExits.length) throw new Unstructured('override region at ' + b.at + ' jumps out')
  }

  // Reverse postorder from the entry
  var order: CfgBlock[] = []
  var seen = new Set<CfgBlock>()
  var dfs = (b: CfgBlock) => {
    seen.add(b)
    for (var s of b.succ) if (!seen.has(s)) dfs(s)
    order.push(b)
  }
  dfs(blocks[0])
  order.reverse()
  order.forEach((b, n) => { b.rpo = n })
  var reachable = order

  // Dominators (Cooper, Harvey and Kennedy)
  for (b of reachable) b.preds = []
  for (b of reachable) for (var s of b.succ) s.preds.push(b)
  var entry = reachable[0]
  entry.idom = entry
  var changed = true
  var intersect = (x: CfgBlock, y: CfgBlock) => {
    while (x !== y) {
      while (x.rpo > y.rpo) x = x.idom!
      while (y.rpo > x.rpo) y = y.idom!
    }
    return x
  }
  while (changed) {
    changed = false
    for (b of reachable) {
      if (b === entry) continue
      var newIdom: CfgBlock | null = null
      for (var p of b.preds) {
        if (p.idom === undefined) continue
        newIdom = newIdom ? intersect(p, newIdom) : p
      }
      if (b.idom !== newIdom) {
        b.idom = newIdom
        changed = true
      }
    }
  }
  for (b of reachable) b.children = []
  for (b of reachable) if (b !== entry) b.idom!.children.push(b)

  // Back edges go to loop headers; a reducible graph's back edges all go to a dominator
  var dominates = (a: CfgBlock, x: CfgBlock) => {
    while (true) {
      if (x === a) return true
      if (x === x.idom) return false
      x = x.idom!
    }
  }
  for (b of reachable) {
    for (s of b.succ) {
      if (s.rpo <= b.rpo) {
        if (!dominates(s, b)) throw new Unstructured('irreducible loop at ' + s.at)
        s.isLoopHeader = true
      }
    }
  }
  var forwardPreds = (x: CfgBlock) => x.preds.filter((p) => p.rpo < x.rpo).length
  for (b of reachable) b.isMerge = forwardPreds(b) >= 2

  var label = (prefix: string, b: CfgBlock) => prefix + b.at

  function doTree (x: CfgBlock, ctx: Context): Node[] {
    var merges = x.children.filter((c) => c.isMerge).sort((a, c) => c.rpo - a.rpo)
    if (x.isLoopHeader) {
      return [{ t: 'loop', label: label('loop', x), body: nodeWithin(x, merges, ctx.concat([{ loop: x }])) }]
    }
    return nodeWithin(x, merges, ctx)
  }

  function nodeWithin (x: CfgBlock, ys: CfgBlock[], ctx: Context): Node[] {
    if (ys.length) {
      var [y, ...rest] = ys
      return ([{ t: 'block', label: label('block', y), body: nodeWithin(x, rest, ctx.concat([{ follow: y }])) }] as Node[]).concat(doTree(y, ctx))
    }
    var out = x.body.slice()
    var t = x.term as Term
    if (t.k === 'return') out.push({ t: 'return' })
    else if (t.k === 'exit') out.push(exit ? { t: 'break', label: exit.label } : { t: 'return' })
    else if (t.k === 'goto') out.push(...doBranch(x, x.succ[0], ctx))
    else if (t.k === 'if') out.push({ t: 'if', cond: t.cond, then: doBranch(x, x.succ[0], ctx), else: doBranch(x, x.succ[1], ctx) })
    return out
  }

  function doBranch (from: CfgBlock, to: CfgBlock, ctx: Context): Node[] {
    if (to.rpo <= from.rpo) return [{ t: 'continue', label: label('loop', to) }]
    if (to.isMerge) return [{ t: 'break', label: label('block', to) }]
    return doTree(to, ctx)
  }

  return doTree(entry, [])
}

export { structure, mergeConditions, Unstructured }
