import { IndexedSurface, PNG } from '../../../index.ts'
import type Page from '../../../lib/Page.ts'

/** The remake's pictures, palette PNGs whose pixels are colour numbers, loaded as surfaces of those numbers. */
export class Pictures {
  declare page: Page

  constructor (page: Page) {
    this.page = page
  }

  /** The picture at path as a surface of its colour numbers. */
  async surface (path: string): Promise<IndexedSurface> {
    const image = await PNG.decode(await this.page.bytes(path), PNG.inflate)
    return new IndexedSurface({ width: image.width, height: image.height, pixels: image.data })
  }
}
