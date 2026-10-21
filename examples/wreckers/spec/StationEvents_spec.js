import { describe, it, expect } from 'vitest'
import { StationEvents } from '../src/StationEvents.js'

describe('StationEvents', () => {
  const setUp = () => {
    const log = []
    const handles = {}
    const sound = {
      channels: [null, { id: 0x21 }],
      effect: (id, ch) => { log.push('effect ' + id + '/' + ch); return (handles[id] = { id }) },
      playTune: (n) => log.push('tune ' + n),
      stopTune: () => log.push('stop tune'),
      silence: () => log.push('silence')
    }
    const events = new StationEvents({
      sound,
      text: { status: (id, param) => 'status ' + id + (param === undefined ? '' : ' ' + param) },
      say: (t) => log.push('say ' + t),
      shake: (n) => log.push('shake ' + n),
      terminal: { open: (s) => log.push('terminal ' + s) },
      terminalState: () => 'state',
      letter: { start: (o, r) => log.push('letter ' + o + ' ' + r) },
      factoryScreen: { open: (n) => log.push('desk ' + n) },
      onLeft: () => log.push('left'),
      onLost: (kind, bulb) => log.push('lost ' + kind + ' ' + bulb)
    })
    return { events, log, sound, handles }
  }

  it('should send each event to its part', () => {
    const { events, log } = setUp()
    events.handle('message', { id: 3, param: 2 })
    events.handle('message', { text: 'PLAIN' })
    events.handle('shake', 6)
    events.handle('tune', 2)
    events.handle('stop tune')
    events.handle('silence')
    events.handle('terminal')
    events.handle('letter', { officer: 1, rank: 3 })
    events.handle('factory desk')
    events.handle('left')
    events.handle('lost', { text: 'bulb', bulb: 2 })
    events.handle('lost', { text: 'destruct' })
    events.handle('hatch')
    events.handle('unknown')
    expect(log).toEqual(['say status 3 2', 'say PLAIN', 'shake 6', 'tune 2', 'stop tune', 'silence', 'terminal state',
      'letter 1 3', 'desk 1', 'left', 'lost bulb 2', 'lost destruct undefined', 'say HATCH'])
  })

  it('should play a sound by id or with its channel and rate, and the noise unless it was the last on channel 1', () => {
    const { events, log, sound, handles } = setUp()
    events.handle('sound', 7)
    events.handle('sound', { id: 8, channel: 3, rate: 2 })
    expect(log).toEqual(['effect 7/undefined', 'effect 8/3'])
    expect(handles[8].rate).toEqual(2)
    events.handle('noise')
    expect(log.length).toEqual(2)
    sound.channels[1] = { id: 5 }
    events.handle('noise')
    expect(log[2]).toEqual('effect 33/1')
  })
})
