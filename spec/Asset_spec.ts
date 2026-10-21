import { describe, it, expect, vi } from 'vitest'
import Asset from '../lib/Asset.ts'

describe('Asset', () => {
  it('should allow New', () => {
    var x1 = new Asset()
    var x2 = new Asset()

    expect(x1).not.toBe(x2)
  })

  describe('load', () => {
    it('should call createElement', () => {
      var ele = { }

      vi.spyOn(document, 'createElement').mockReturnValue(ele)
      var x1 = new Asset({ src: 'SOURCE' })

      x1.load()

      expect(document.createElement).toHaveBeenCalledWith('img')
      expect(x1.element).toBe(ele)
      expect(ele.src).toEqual('SOURCE')
    })

    it('should call callback', () => {
      var ele = { }
      var cb = { cb: () => {} }
      vi.spyOn(document, 'createElement').mockReturnValue(ele)
      vi.spyOn(cb, 'cb').mockImplementation(() => {})

      var x1 = new Asset({ src: 'SOURCE' })

      x1.load(cb.cb)
      ele.onload({ returnValue: true })

      expect(cb.cb).toHaveBeenCalledWith(null, x1)
    })

    it('should call callback with error', () => {
      var ele = { }
      var cb = { cb: () => {} }
      vi.spyOn(document, 'createElement').mockReturnValue(ele)
      vi.spyOn(cb, 'cb').mockImplementation(() => {})

      var x1 = new Asset({ src: 'SOURCE' })

      x1.load(cb.cb)
      ele.onerror()

      expect(cb.cb).toHaveBeenCalledWith(new Error('Asset failed to load: SOURCE'), x1)
    })
  })
})
