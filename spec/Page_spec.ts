import { describe, it, expect, vi } from 'vitest'
import Page from '../lib/Page.ts'
import type { PageWindow } from '../lib/Page.ts'
import { stub } from './helpers/spies.ts'
import type { Mock } from 'vitest'

// A window with only what the page reads, and what the spec puts on it
interface FakeWindow {
  document: { title: string, createElement?: (tag: string) => MadeElement }
  performance: { now: () => number }
  location: { hostname: string, search: string, reload: Mock }
  fetch: (path: string) => Promise<{ ok: boolean, json?: () => Promise<unknown>, arrayBuffer?: () => Promise<ArrayBuffer>, status?: number }>
  Image?: new () => object
  made?: MadeElement[]
  Blob?: new (parts: string[], options: unknown) => object
  URL?: { createObjectURL: (blob: { parts: string[] }) => string, revokeObjectURL: Mock }
  setTimeout?: (fn: () => void) => void
}
// The window that makes files, with the elements it made
interface FilesWindow extends FakeWindow {
  made: MadeElement[]
  URL: { createObjectURL: (blob: { parts: string[] }) => string, revokeObjectURL: Mock }
}
// An element the files window made, and what the page set on it
interface MadeElement {
  tag: string
  click: Mock
  download?: string
  href?: string
  type?: string
  accept?: string
  files?: Array<{ name: string, text: () => Promise<string> }>
  onchange: () => void
}

describe('Page', () => {
  function window () {
    const w: FakeWindow = {
      document: { title: 'doc' },
      performance: { now: () => 1500 },
      location: { hostname: 'host', search: '?original', reload: vi.fn() },
      fetch: (path: string) => Promise.resolve(path === 'good.json' ? { ok: true, json: () => Promise.resolve({ v: 1 }) } : { ok: false, status: 404 })
    }
    w.Image = class {
      declare onload: () => void
      declare onerror: () => void
      set src (path: string) {
        if (path === 'good.png') this.onload()
        else this.onerror()
      }
    }
    return w
  }

  it('should give the page its clock, address, random and reload', () => {
    const page = new Page({ window: stub<PageWindow>(window()) })
    expect(page.document.title).toEqual('doc')
    expect(page.now()).toEqual(1500)
    expect(page.seconds()).toEqual(1.5)
    expect(page.hostname).toEqual('host')
    expect(page.search).toEqual('?original')
    for (let i = 0; i < 20; i++) {
      const r = page.random(3, 5)
      expect(r >= 3 && r <= 5 && Number.isInteger(r)).toBe(true)
    }
    page.reload()
    expect(page.window.location.reload).toHaveBeenCalled()
    for (let i = 0; i < 20; i++) {
      const f = page.fraction()
      expect(f >= 0 && f < 1).toBe(true)
    }
  })

  it('should load a file as bytes by path, rejecting what cannot be read', async () => {
    const w = window()
    w.fetch = (path: string) => Promise.resolve(path === 'good.bin' ? { ok: true, arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer) } : { ok: false, status: 404 })
    const page = new Page({ window: stub<PageWindow>(w) })
    expect(Array.from(await page.bytes('good.bin'))).toEqual([1, 2, 3])
    await expect(page.bytes('bad.bin')).rejects.toThrow('bad.bin: 404')
  })

  it('should load JSON and images by path, rejecting what cannot be read', async () => {
    const page = new Page({ window: stub<PageWindow>(window()) })
    expect(await page.json('good.json')).toEqual({ v: 1 })
    await expect(page.json('bad.json')).rejects.toThrow('bad.json: 404')
    expect(await page.image('good.png')).toBeDefined()
    await expect(page.image('bad.png')).rejects.toThrow('could not load bad.png')
  })

  // A window whose document makes elements that record what is done to them
  function filesWindow () {
    const w = stub<FilesWindow>(window())
    w.made = []
    w.document.createElement = (tag: string) => {
      const e = stub<MadeElement>({ tag, click: vi.fn() })
      w.made.push(e)
      return e
    }
    w.Blob = class {
      declare parts: string[]
      declare options: unknown
      constructor (parts: string[], options: unknown) { this.parts = parts; this.options = options }
    }
    w.URL = { createObjectURL: (blob: { parts: string[] }) => 'blob:' + blob.parts[0].length, revokeObjectURL: vi.fn() }
    w.setTimeout = (fn: () => void) => fn()
    return w
  }

  it('should offer data as a JSON file to save', () => {
    const w = filesWindow()
    const page = new Page({ window: stub<PageWindow>(w) })
    page.download('game.json', { v: 1 })
    const a = w.made[0]
    expect(a.tag).toEqual('a')
    expect(a.download).toEqual('game.json')
    expect(a.href).toEqual('blob:7')
    expect(a.click).toHaveBeenCalled()
    expect(w.URL.revokeObjectURL).toHaveBeenCalledWith('blob:7')
    page.download('notes.txt', 'plain', 'text/plain')
    expect(w.made[1].href).toEqual('blob:5')
  })

  it('should pick a JSON file, rejecting one that is not JSON', async () => {
    const w = filesWindow()
    const page = new Page({ window: stub<PageWindow>(w) })
    const picked = page.pickJson()
    const input = w.made[0]
    expect([input.tag, input.type, input.accept]).toEqual(['input', 'file', '.json,application/json'])
    expect(input.click).toHaveBeenCalled()
    input.files = [{ name: 'save.json', text: () => Promise.resolve('{"v":2}') }]
    input.onchange()
    expect(await picked).toEqual({ v: 2 })
    const bad = page.pickJson()
    const again = w.made[1]
    again.files = [{ name: 'save.txt', text: () => Promise.resolve('nope') }]
    again.onchange()
    await expect(bad).rejects.toThrow('save.txt: not JSON')
  })
})

describe('Page storage', () => {
  it('should keep values as JSON and give the fallback without them or without storage', () => {
    const kept: Record<string, string> = {}
    const w = { localStorage: { getItem: (k: string) => kept[k] === undefined ? null : kept[k], setItem: (k: string, v: string) => { kept[k] = v }, removeItem: (k: string) => { delete kept[k] } } }
    const page = new Page({ window: stub<PageWindow>(w) })
    expect(page.stored('score', 0)).toBe(0)
    expect(page.store('score', { best: 12 })).toBe(true)
    expect(kept.score).toBe('{"best":12}')
    expect(page.stored('score')).toEqual({ best: 12 })
    page.store('score', undefined)
    expect(page.stored('score')).toBe(null)
    const none = new Page({ window: stub<PageWindow>({ get localStorage (): Storage { throw new Error('refused') } }) })
    expect(none.stored('score', 7)).toBe(7)
    expect(none.store('score', 1)).toBe(false)
  })
})
