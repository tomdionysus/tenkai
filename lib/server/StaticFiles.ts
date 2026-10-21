// The page's files served by the game's Node server (server/index.mjs), so that one port gives both the client and
// the game: the page loads from it and finds the game at its own host's /game (Tenkai's ServerFinder). Files come from
// one folder (the game's folder), and only the paths allowed (index.html, data/, out/ with the built bundle): nothing else
// there (the server's own code, the tools' traces) and nothing outside it is served.

import fs from 'fs'
import path from 'path'
import type { IncomingMessage, ServerResponse } from 'http'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.css': 'text/css',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg'
}

/** The options of a {@link StaticFiles}. */
export interface StaticFilesOptions {
  allow?: string[] | null
}

export class StaticFiles {
  declare root: string
  declare allow: string[] | null

  /**
   * @param root The folder served
   * @param options
   * @param options.allow The paths served: a file ('/index.html') or a folder's prefix ('/data/'); '/'
   *   is the folder's index.html (default everything)
   */
  constructor (root: string, { allow = null }: StaticFilesOptions = {}) {
    this.root = path.resolve(root)
    this.allow = allow
  }

  /** Whether a request's path is one served. */
  allowed (name: string): boolean {
    if (!this.allow || name === '/') return true
    return this.allow.some((a) => a.endsWith('/') ? name.startsWith(a) : name === a)
  }

  /**
   * Answer a GET or HEAD request with a file (index.html for a folder), or 404; true if it is answered. The file is
   * streamed, so a large one does not hold up the game's clock.
   */
  serve (req: IncomingMessage, res: ServerResponse): boolean | ServerResponse {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false
    let name
    try {
      name = decodeURIComponent(new URL(String(req.url), 'http://x').pathname)
    } catch (e) {
      return this.missing(res)
    }
    if (!this.allowed(name)) return this.missing(res)
    const file = path.resolve(this.root, '.' + name)
    if (file !== this.root && !file.startsWith(this.root + path.sep)) return this.missing(res)
    this.send(req, res, file)
    return true
  }

  async send (req: IncomingMessage, res: ServerResponse, file: string): Promise<ServerResponse | true | undefined> {
    try {
      let stat = await fs.promises.stat(file)
      if (stat.isDirectory()) {
        file = path.join(file, 'index.html')
        stat = await fs.promises.stat(file)
      }
      if (!stat.isFile()) return this.missing(res)
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-cache'
      })
      if (req.method === 'HEAD') return res.end()
      const stream = fs.createReadStream(file)
      stream.on('error', () => res.destroy())
      res.on('close', () => stream.destroy())
      stream.pipe(res)
    } catch (e) {
      this.missing(res)
    }
  }

  missing (res: ServerResponse): ServerResponse | true {
    if (res.headersSent) return res.destroy()
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('not found\n')
    return true
  }
}
