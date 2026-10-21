import { vi } from 'vitest'

// An object of stub functions: spyObject(['a', 'b']) or spyObject('name', ['a', 'b']), each a vi.fn() returning
// nothing; or spyObject('name', { a: 1 }), each returning its value.
export function spyObject (...args) {
  const methods = typeof args[0] === 'string' ? args[1] : args[0]
  const x = {}
  if (Array.isArray(methods)) for (const m of methods) x[m] = vi.fn()
  else for (const [m, v] of Object.entries(methods)) x[m] = vi.fn(() => v)
  return x
}

// Stubs the named methods of an object in place
export function addSpies (obj, names) {
  for (const m of names) vi.spyOn(obj, m).mockImplementation(() => {})
  return obj
}
