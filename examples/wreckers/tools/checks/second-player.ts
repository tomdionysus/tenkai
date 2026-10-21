// A second player for trying multiplayer by hand or with frames/two.json: a GameClient over a real WebSocket to
// server/index.ts that wakes an officer, walks him a little and stays until stopped (Ctrl-C).
//
//   npx tsx tools/checks/second-player.ts [officer 0-2] [ws address]     (default 1, ws://127.0.0.1:8053/game)
/* global WebSocket */
import { GameClient } from '../../../../index.ts'
import type { WreckersClient } from '../../src/ServerLink.ts'

const k = Number(process.argv[2] || 1)
const address = process.argv[3] || 'ws://127.0.0.1:8053/game'
const client: WreckersClient = new GameClient({ socket: new WebSocket(address), name: 'second' })
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const where = () => {
  // (asked once welcomed)
  const o = client.state!.places[0].crew[k]
  return o.body.x + ',' + o.body.y + ' at tick ' + client.tick
}
client.onWelcome = () => console.log('joined as player ' + client.player!.number)
client.onClose = () => process.exit(0)
await wait(500)
client.act({ wake: k })
await wait(2500)
console.log('officer ' + k + ' woken: ' + where())
for (const keys of [{ down: true }, { down: true, right: true }, { left: true }]) {
  client.input(Object.assign({ up: false, down: false, left: false, right: false }, keys))
  await wait(1200)
  console.log(Object.keys(keys).join('+') + ': ' + where())
}
client.input({ up: false, down: false, left: false, right: false })
process.on('SIGINT', () => {
  client.leave()
  process.exit(0)
})
