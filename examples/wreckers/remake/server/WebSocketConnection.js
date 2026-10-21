// One client's WebSocket on the server (after the handshake, server/WebSocketServer.js): the protocol's frames
// read and written, with the limits a long-running server needs: a message too large or a frame unmasked closes
// it; a client that stops answering is found by the heartbeat (`alive`); a client that does not read what it is
// sent is not sent more (`send` answers false while its socket's buffer is full) and is closed if it stays stuck.
// With permessage-deflate agreed in the handshake (`deflate`), messages are compressed both ways, each on its own
// (no context kept between them): a game's JSON shrinks to a tenth.

import zlib from 'zlib'

const TEXT = 0x1
const CLOSE = 0x8
const PING = 0x9
const PONG = 0xa
// The end of a sync-flushed deflate block, left off a compressed message and put back to inflate it
const TAIL = Buffer.from([0x00, 0x00, 0xff, 0xff])
// Messages shorter than this are sent as they are
const SMALL = 256

export class WebSocketConnection {
  /**
   * @param {object} options
   * @param {object} options.socket The upgraded `net.Socket`
   * @param {function} options.onMessage `onMessage(text)`, a whole text message
   * @param {function} options.onClose `onClose()`, once, however it ends
   * @param {number} options.maxMessage The largest message taken, in bytes (default 64 KiB)
   * @param {number} options.highWater Bytes buffered for the client over which nothing more is sent (default 1 MiB)
   * @param {number} options.stuckFor Milliseconds a client may stay over `highWater` before it is closed (default 10000)
   * @param {function} options.now Milliseconds (default Date.now)
   * @param {boolean} options.deflate Whether permessage-deflate was agreed (default false)
   */
  constructor ({ socket, onMessage, onClose, maxMessage = 65536, highWater = 1048576, stuckFor = 10000, now = Date.now, deflate = false }) {
    this.deflate = deflate
    this.compressed = false
    this.socket = socket
    this.onMessage = onMessage
    this.onClose = onClose
    this.maxMessage = maxMessage
    this.highWater = highWater
    this.stuckFor = stuckFor
    this.now = now
    this.buffer = Buffer.alloc(0)
    this.parts = []
    this.partsSize = 0
    this.closed = false
    this.heard = now()
    this.stuckSince = null
    socket.setNoDelay(true)
    socket.on('data', (chunk) => this.data(chunk))
    socket.on('close', () => this.end())
    socket.on('error', () => this.end())
  }

  // Bytes from the client: every whole frame in them
  data (chunk) {
    if (this.closed) return
    this.heard = this.now()
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk
    for (;;) {
      const frame = WebSocketConnection.frame(this.buffer, this.maxMessage)
      if (!frame) break
      if (frame.error) return this.close(frame.error === 'too large' ? 1009 : 1002)
      this.buffer = this.buffer.subarray(frame.size)
      if (!frame.masked) return this.close(1002)
      // Only the first frame of a compressed message may have RSV1, and only with deflate agreed; RSV2 and 3 never
      if (frame.rsv & 3 || (frame.rsv & 4 && (!this.deflate || frame.opcode === 0 || frame.opcode >= 0x8))) return this.close(1002)
      if (frame.opcode === CLOSE) {
        this.write(CLOSE, frame.payload.subarray(0, 2))
        return this.close()
      }
      if (frame.opcode === PING) this.write(PONG, frame.payload)
      else if (frame.opcode === TEXT || frame.opcode === 0) {
        if (frame.opcode === TEXT) this.compressed = (frame.rsv & 4) !== 0
        this.partsSize += frame.payload.length
        if (this.partsSize > this.maxMessage) return this.close(1009)
        this.parts.push(frame.payload)
        if (frame.fin) {
          let body = Buffer.concat(this.parts)
          this.parts = []
          this.partsSize = 0
          if (this.compressed) {
            try {
              body = zlib.inflateRawSync(Buffer.concat([body, TAIL]), { maxOutputLength: this.maxMessage, finishFlush: zlib.constants.Z_SYNC_FLUSH })
            } catch (e) {
              return this.close(e.code === 'ERR_BUFFER_TOO_LARGE' || e instanceof RangeError ? 1009 : 1007)
            }
          }
          this.onMessage(body.toString('utf8'))
          if (this.closed) return
        }
      }
    }
    // What is left is part of a frame: kept as its own copy, so the chunk it came in can go
    if (this.buffer.length) this.buffer = Buffer.from(this.buffer)
  }

  /**
   * Sends a text message, unless the client is not reading what it is sent: false then (and the connection closed
   * if it has been stuck for `stuckFor`).
   */
  send (text) {
    if (this.closed) return false
    if (this.socket.writableLength > this.highWater) {
      if (this.stuckSince === null) this.stuckSince = this.now()
      else if (this.now() - this.stuckSince > this.stuckFor) this.close(1013)
      return false
    }
    this.stuckSince = null
    const body = Buffer.from(text, 'utf8')
    if (this.deflate && body.length >= SMALL) {
      const packed = zlib.deflateRawSync(body, { finishFlush: zlib.constants.Z_SYNC_FLUSH })
      this.write(TEXT, packed.subarray(0, packed.length - TAIL.length), true)
    } else this.write(TEXT, body)
    return true
  }

  /** The heartbeat: a ping, and whether the client has been heard from within `silence` milliseconds. */
  alive (silence) {
    if (this.closed) return false
    if (this.now() - this.heard > silence) {
      this.close(1001)
      return false
    }
    this.write(PING, Buffer.alloc(0))
    return true
  }

  /** Closes it with a code (1000 normal, 1001 going away, 1002 protocol, 1009 too large, 1013 try again later). */
  close (code = 1000) {
    if (this.closed) return
    const payload = Buffer.alloc(2)
    payload.writeUInt16BE(code, 0)
    this.write(CLOSE, payload)
    this.socket.end()
    // A client that never closes its side is cut off
    setTimeout(() => this.socket.destroy(), 2000).unref()
    this.end()
  }

  // However it ends: once, and nothing kept
  end () {
    if (this.closed) return
    this.closed = true
    this.buffer = Buffer.alloc(0)
    this.parts = []
    this.onClose()
  }

  /** Writes one unmasked frame (a server's frames are not masked); `compressed` sets RSV1. */
  write (opcode, payload, compressed = false) {
    if (this.socket.destroyed || !this.socket.writable) return
    const n = payload.length
    const first = 0x80 | (compressed ? 0x40 : 0) | opcode
    const head = n < 126 ? Buffer.from([first, n]) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10)
    if (n >= 126 && n < 65536) {
      head[0] = first
      head[1] = 126
      head.writeUInt16BE(n, 2)
    } else if (n >= 65536) {
      head[0] = first
      head[1] = 127
      head.writeBigUInt64BE(BigInt(n), 2)
    }
    this.socket.write(Buffer.concat([head, payload]))
  }

  /**
   * One frame from the start of `buffer`: `{ fin, rsv, opcode, masked, payload, size }`, null until it has all
   * arrived, or `{ error }` for one longer than `max` or malformed.
   */
  static frame (buffer, max = Infinity) {
    if (buffer.length < 2) return null
    const fin = (buffer[0] & 0x80) !== 0
    const rsv = (buffer[0] >> 4) & 7
    const opcode = buffer[0] & 0x0f
    const masked = (buffer[1] & 0x80) !== 0
    let length = buffer[1] & 0x7f
    let at = 2
    if (length === 126) {
      if (buffer.length < 4) return null
      length = buffer.readUInt16BE(2)
      at = 4
    } else if (length === 127) {
      if (buffer.length < 10) return null
      const big = buffer.readBigUInt64BE(2)
      if (big > BigInt(Number.MAX_SAFE_INTEGER)) return { error: 'too large' }
      length = Number(big)
      at = 10
    }
    if (length > max) return { error: 'too large' }
    if (opcode >= 0x8 && (length > 125 || !fin)) return { error: 'malformed' }
    const mask = masked ? buffer.subarray(at, at + 4) : null
    if (masked) at += 4
    if (buffer.length < at + length) return null
    const payload = Buffer.from(buffer.subarray(at, at + length))
    if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]
    return { fin, rsv, opcode, masked, payload, size: at + length }
  }
}
