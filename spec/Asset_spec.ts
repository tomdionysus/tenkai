import { describe, it, expect, vi, beforeEach } from 'vitest'
import Asset from '../lib/Asset.ts'
import { pictureOf } from '../lib/types.ts'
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
    var bitmap = { close: vi.fn() }
    var decode = vi.fn()
    beforeEach(() => {
      bitmap.close.mockReset()
      decode.mockReset().mockResolvedValue(bitmap)
      vi.stubGlobal('createImageBitmap', decode)
    })

    // An asset whose image has come, being decoded
    var fetched = (options?: { signal: AbortSignal }) => {
      var ele = stub<FakeImage>({ })
      vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLElement>(ele))
      var asset = new Asset({ src: 'SOURCE' })
      var loading = asset.load(options)
      ele.onload({})
      return { ele, asset, loading }
    }

    it('should have the image decoded, and give that to be drawn', async () => {
      var { ele, asset, loading } = fetched()
      await loading
      expect(decode).toHaveBeenCalledWith(ele)
      expect(asset.element).toBe(ele)
      expect(asset.bitmap).toBe(bitmap)
      expect(pictureOf(asset)).toBe(bitmap)
    })

    it('should leave the element to be drawn when it cannot be decoded ahead', async () => {
      decode.mockRejectedValue(new Error('no size'))
      var { ele, asset, loading } = fetched()
      expect(await loading).toBe(asset)
      expect(asset.bitmap).toBeUndefined()
      expect(pictureOf(asset)).toBe(ele)
    })

    it('should leave the image undecoded when decode is false', async () => {
      var ele = stub<FakeImage>({ })
      vi.spyOn(document, 'createElement').mockReturnValue(stub<HTMLElement>(ele))
      var asset = new Asset({ src: 'SOURCE', decode: false })
      var loading = asset.load()
      ele.onload({})
      await loading
      expect(decode).not.toHaveBeenCalled()
      expect(asset.bitmap).toBeUndefined()
      expect(pictureOf(asset)).toBe(ele)
    })

    it('should reject when the signal aborts during the decoding, and keep nothing', async () => {
      var control = new AbortController()
      decode.mockImplementation(async () => { control.abort(new Error('changed my mind')); return bitmap })
      var { asset, loading } = fetched({ signal: control.signal })
      await expect(loading).rejects.toThrow('changed my mind')
      expect(bitmap.close).toHaveBeenCalled()
      expect(asset.bitmap).toBeUndefined()
    })

    it('should free the last bitmap when loaded again', async () => {
      var { asset, loading } = fetched()
      await loading
      asset.load()
      expect(bitmap.close).toHaveBeenCalled()
      expect(asset.bitmap).toBeUndefined()
    })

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
