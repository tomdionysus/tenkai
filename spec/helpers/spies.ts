import { vi } from 'vitest'
import type { Mock } from 'vitest'

/** A stub function, as `vi.fn()` makes. */
export type Stub = Mock<(...args: unknown[]) => unknown>

/**
 * An object of stub functions: spyObject(['a', 'b']) or spyObject('name', ['a', 'b']), each a vi.fn() returning
 * nothing; or spyObject('name', { a: 1 }), each returning its value.
 */
export function spyObject<K extends string> (methods: K[]): Record<K, Stub>
export function spyObject<K extends string> (name: string, methods: K[]): Record<K, Stub>
export function spyObject<T extends Record<string, unknown>> (name: string, returns: T): Record<keyof T, Stub>
export function spyObject (...args: unknown[]): Record<string, Stub> {
  const methods = typeof args[0] === 'string' ? args[1] : args[0]
  const x: Record<string, Stub> = {}
  if (Array.isArray(methods)) for (const m of methods) x[String(m)] = vi.fn()
  else for (const [m, v] of Object.entries(methods as Record<string, unknown>)) x[m] = vi.fn(() => v)
  return x
}

/** Stubs the named methods of an object in place */
export function addSpies<T extends object> (obj: T, names: Array<keyof T & string>): T {
  for (const m of names) vi.spyOn(obj, m as never).mockImplementation((() => {}) as never)
  return obj
}

/** A stand-in for a T in a spec: only the members the spec uses, passed where a T is taken. */
export function stub<T> (partial: object): T {
  return partial as T
}
