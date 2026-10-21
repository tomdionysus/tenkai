// Tidy the relooper's output into natural code: drop breaks and continues that only go where control would
// fall anyway, unwrap blocks nothing breaks out of, drop unused labels, and turn loops that test at the top
// into while loops. Each rewrite keeps the meaning.
import type { Cond } from './decode.ts'
import type { Node } from './structure.ts'

/** Where control goes after a statement: on to the next one, or at the end of a list, out by a break or continue. */
interface Fall {
  break?: string
  continue?: string | null
  stmt?: boolean
}

type LoopNode = Extract<Node, { t: 'loop' }>

/** Simplify a statement list; `fall` is where falling off its end goes: { break: label } | { continue: label } | null (return). */
function simplify (list: Node[], fall: Fall | null): Node[] {
  var out: Node[] = []
  for (var i = 0; i < list.length; i++) {
    var n: Node | Node[] = list[i]
    var tail = i === list.length - 1
    var next = tail ? fall : { stmt: true }
    n = node(n, next)
    if (Array.isArray(n)) out.push(...n)
    else if (n) out.push(n)
  }
  // A jump at the end that goes where falling off goes anyway is redundant
  while (out.length && same(out[out.length - 1], fall)) out.pop()
  // Code after a break, continue or return never runs
  var cut = out.findIndex((n) => n.t === 'break' || n.t === 'continue' || n.t === 'return')
  if (cut >= 0) out.length = cut + 1
  return out
}

function same (n: Node, fall: Fall | null): boolean {
  if (!fall) return n.t === 'return'
  if (fall.break) return n.t === 'break' && n.label === fall.break
  if (fall.continue) return n.t === 'continue' && n.label === fall.continue
  return false
}

function node (n: Node, fall: Fall | null): Node | Node[] {
  switch (n.t) {
    case 'if': {
      var then = simplify(n.then, fall)
      var els = simplify(n.else, fall)
      // Conditions are tests without side effects, so an if with nothing in it can go
      if (!then.length && !els.length) return []
      if (!then.length) return { t: 'if', cond: negate(n.cond), then: els, else: [] }
      // if (c) { A; break X } else { break X } with the same jump at both ends: hoist it out
      return { t: 'if', cond: n.cond, then, else: els }
    }
    case 'block': {
      var body = simplify(n.body, fall && fall.break === n.label ? fall : { break: n.label })
      var used = uses(body, n.label)
      // A block at the tail whose label means "fall through" can be unwrapped
      if (!used) return body
      return { t: 'block', label: n.label, body }
    }
    case 'loop': {
      var lb = simplify(n.body, { continue: n.label })
      var loop: LoopNode = { t: 'loop', label: n.label, body: lb }
      return whileLoop(loop, fall)
    }
    case 'override':
      return { t: 'override', label: n.label, body: simplify(n.body, { break: n.label }) }
  }
  return n
}

/** while (true) { if (!c) break out; ... } is while (c) { ... } when `out` is where the loop falls to. */
function whileLoop (loop: LoopNode, fall: Fall | null): Node {
  var first = loop.body[0]
  if (first && first.t === 'if' && !first.else.length && first.then.length === 1 && first.then[0].t === 'break' && fall && fall.break === first.then[0].label) {
    return { t: 'while', label: loop.label, cond: negate(first.cond), body: loop.body.slice(1) }
  }
  return loop
}

function negate (c: Cond): Cond {
  if (c.k === 'not') return c.a
  return { k: 'not', a: c }
}

function uses (list: Node[], label: string | null): boolean {
  for (var n of list) {
    if ((n.t === 'break' || n.t === 'continue') && n.label === label) return true
    if (n.t === 'if' && uses(n.then, label)) return true
    if (n.t === 'if' && uses(n.else, label)) return true
    if ((n.t === 'loop' || n.t === 'while' || n.t === 'block' || n.t === 'override') && uses(n.body, label)) return true
  }
  return false
}

/** Drop the labels of loops and blocks that nothing names, and of breaks and continues that target the innermost loop. */
function unlabel (list: Node[], innermost: string | null): Node[] {
  for (var n of list) {
    if (n.t === 'loop' || n.t === 'while') {
      unlabel(n.body, n.label)
      if (!uses(n.body, n.label)) n.label = null
    } else if (n.t === 'block' || n.t === 'override') {
      unlabel(n.body, innermost)
    } else if (n.t === 'if') {
      unlabel(n.then, innermost)
      unlabel(n.else, innermost)
    } else if (n.t === 'continue' && n.label === innermost) {
      n.bare = true
    }
  }
  return list
}

export { simplify, unlabel }
