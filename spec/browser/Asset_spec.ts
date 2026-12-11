import { describe, it, expect } from 'vitest'
import Asset from '../../lib/Asset.ts'
import { blank, blocks, RED, GREEN, BLUE } from './page.ts'

const HALF = [255, 0, 0, 128]

const pixels = (source: CanvasImageSource, width: number, height: number): number[] => {
  const { context } = blank(width, height)
  context.drawImage(source, 0, 0)
  return [...context.getImageData(0, 0, width, height).data]
}

describe('Asset in a browser', () => {
  it('loads a picture, and its bitmap has the same pixels', async () => {
    const src = blocks([[RED, GREEN], [BLUE, HALF]], 4).toDataURL()
    const asset = await new Asset({ src }).load()
    expect(asset.element!.naturalWidth).toBe(8)
    expect([asset.bitmap!.width, asset.bitmap!.height]).toEqual([8, 8])
    expect(pixels(asset.bitmap!, 8, 8)).toEqual(pixels(asset.element!, 8, 8))
    expect(pixels(asset.bitmap!, 8, 8).slice(0, 4)).toEqual(RED)
  })

  it('loads a drawing with no size of its own, without a bitmap', async () => {
    const src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1"><rect width="2" height="1"/></svg>')
    const asset = await new Asset({ src }).load()
    expect(asset.element).toBeInstanceOf(HTMLImageElement)
    expect(asset.bitmap).toBeUndefined()
  })

  it('is rejected for what is not a picture', async () => {
    await expect(new Asset({ src: 'data:image/png;base64,AAAA' }).load()).rejects.toThrow('Asset failed to load')
  })

  it('gives up when its signal aborts', async () => {
    const controller = new AbortController()
    const loading = new Asset({ src: blocks([[RED]]).toDataURL() }).load({ signal: controller.signal })
    controller.abort(new Error('enough'))
    await expect(loading).rejects.toThrow('enough')
  })
})
