// An emulator session kept alive between probes, for finding the way in and the game's records by hand: one
// OriginalGame, its commands taken over HTTP (POST the commands, a line each; the answers come back a line each).
// `move <dx> <dy>` moves the mouse in steps of a few counts a frame (the game reads the counters each frame);
// `peekhex <addr> <len>` answers the bytes as hex.
//
//   npx tsx tools/checks/session.ts [port 8085]
//   curl -s --data-binary $'run 600\nshot build/s.png' http://127.0.0.1:8085/
import http from 'http'
import { OriginalGame } from './OriginalGame.ts'

const port = Number(process.argv[2] || 8085)
const game = await new OriginalGame({ log: (l) => process.stderr.write(l + '\n') }).start()
const STEP = 4

async function run (line: string): Promise<string> {
  const [cmd, ...args] = line.trim().split(/\s+/)
  switch (cmd) {
    case 'move': {
      let [dx, dy] = args.map(Number)
      while (dx || dy) {
        const sx = Math.max(-STEP, Math.min(STEP, dx))
        const sy = Math.max(-STEP, Math.min(STEP, dy))
        await game.send(`mouse ${sx} ${sy}`)
        await game.send('run 1')
        dx -= sx
        dy -= sy
      }
      return 'ok moved'
    }
    case 'peekhex': {
      const b = await game.peek(parseInt(args[0], 16), parseInt(args[1], 16))
      return b.toString('hex')
    }
    case 'history': case 'accesses': case 'regs':
      return (await game.lines(line.trim())).join('\n')
    default:
      return game.send(line.trim())
  }
}

http.createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', async () => {
    const out: string[] = []
    try {
      for (const line of body.split('\n')) if (line.trim()) out.push(await run(line))
    } catch (e) { out.push('error ' + (e as Error).message) }
    res.end(out.join('\n') + '\n')
  })
}).listen(port, '127.0.0.1', () => console.log('session on ' + port))
