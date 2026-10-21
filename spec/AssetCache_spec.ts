import { describe, it, expect, vi, beforeEach } from 'vitest'
import AssetCache from '../lib/AssetCache.ts'
import { stub } from './helpers/spies.ts'

// The image elements the spec hands the cache: plain objects the cache sets the handlers and source of
interface FakeImage {
  complete: boolean
  naturalWidth: number
  src: string
  onload: () => void
  onerror: () => void
}

describe('AssetCache', () => {
  var elements: FakeImage[]
  beforeEach(() => {
    elements = []
    vi.spyOn(document, 'createElement').mockImplementation(() => {
      var el = stub<FakeImage>({ complete: false, naturalWidth: 0 })
      elements.push(el)
      return stub<HTMLElement>(el)
    })
  })

  it('should create an image with the base prefixed to the path', () => {
    var cache = new AssetCache({ base: 'img/' })
    var entry = cache.image('dock.jpg')
    expect(document.createElement).toHaveBeenCalledWith('img')
    expect(entry.element.src).toEqual('img/dock.jpg')
  })

  it('should return the same entry for the same path', () => {
    var cache = new AssetCache()
    expect(cache.image('a.png')).toBe(cache.image('a.png'))
    expect(elements.length).toEqual(1)
  })

  it('should resolve ready with the element once loaded', () => new Promise<void>((done) => {
    var cache = new AssetCache()
    var entry = cache.image('a.png')
    entry.ready.then((img) => {
      expect(img).toBe(entry.element)
      done()
    })
    stub<FakeImage>(entry.element).onload()
  }))

  it('should resolve ready with null if loading fails', () => new Promise<void>((done) => {
    var cache = new AssetCache()
    var entry = cache.image('missing.png')
    entry.ready.then((img) => {
      expect(img).toBeNull()
      done()
    })
    stub<FakeImage>(entry.element).onerror()
  }))

  it('should preload several images', () => new Promise<void>((done) => {
    var cache = new AssetCache()
    cache.preload(['a.png', 'b.png']).then((imgs) => {
      expect(imgs.length).toEqual(2)
      done()
    })
    elements.forEach((el) => el.onload())
  }))

  it('should report whether an image has loaded', () => {
    var cache = new AssetCache()
    expect(cache.loaded('a.png')).toBe(false)
    var entry = cache.image('a.png')
    expect(cache.loaded('a.png')).toBe(false)
    var element = stub<FakeImage>(entry.element)
    element.complete = true
    element.naturalWidth = 10
    expect(cache.loaded('a.png')).toBe(true)
  })
})
