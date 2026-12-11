import { describe, it, expect, vi } from 'vitest'
import Asset from '../lib/Asset.ts'
import { stub } from './helpers/spies.ts'

// The image element the spec hands the asset: a plain object the asset sets the handlers and source of
interface FakeImage {
  src?: string
  onload: (event: unknown) => void
  onerror: () => void
}

describe('Asset', () => {
  it('should allow New', () => {
    var x1 = new Asset()
    var x2 = new Asset()

    expect(x1).not.toBe(x2)
  })

  describe('load', () => {
    it('should call createElement', () => {
      var ele = stub<FakeImage>({ })

      vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLElement>(ele))
      var x1 = new Asset({ src: 'SOURCE' })

      x1.load()

      expect(document.createElement).toHaveBeenCalledWith('img')
      expect(x1.element).toBe(ele)
      expect(ele.src).toEqual('SOURCE')
    })

    it('should promise the asset, once its image has loaded', async () => {
      var ele = stub<FakeImage>({ })
      vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLElement>(ele))

      var x1 = new Asset({ src: 'SOURCE' })
      var loading = x1.load()
      ele.onload({ returnValue: true })

      expect(await loading).toBe(x1)
    })

    it('should reject when the image fails to load', async () => {
      var ele = stub<FakeImage>({ })
      vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLElement>(ele))

      var loading = new Asset({ src: 'SOURCE' }).load()
      ele.onerror()

      await expect(loading).rejects.toThrow('Asset failed to load: SOURCE')
    })

    it('should stop loading when the signal aborts, and reject with its reason', async () => {
      var ele = stub<FakeImage>({ })
      vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLElement>(ele))
      var control = new AbortController()

      var loading = new Asset({ src: 'SOURCE' }).load({ signal: control.signal })
      control.abort(new Error('changed my mind'))

      await expect(loading).rejects.toThrow('changed my mind')
      expect(ele.src).toEqual('')
      expect(ele.onload).toBeNull()
    })

    it('should not begin with a signal already aborted', async () => {
      vi.spyOn(document, 'createElement')

      await expect(new Asset({ src: 'SOURCE' }).load({ signal: AbortSignal.abort(new Error('too late')) })).rejects.toThrow('too late')
      expect(document.createElement).not.toHaveBeenCalled()
    })

    it('should leave a loaded image alone when the signal aborts later', async () => {
      var ele = stub<FakeImage>({ })
      vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLElement>(ele))
      var control = new AbortController()

      var loading = new Asset({ src: 'SOURCE' }).load({ signal: control.signal })
      ele.onload({})
      await loading
      control.abort()

      expect(ele.src).toEqual('SOURCE')
    })
  })
})
