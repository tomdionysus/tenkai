import { describe, it, expect } from 'vitest'
import { StationEvents } from '../src/StationEvents.ts'
import type { EventSound } from '../src/StationEvents.ts'
import type { TerminalState } from '../src/TerminalScreen.ts'
import type { SentEventArgs } from '../common/types.ts'

describe('StationEvents', () => {
  const setUp = () => {
    const log: string[] = []
    const handles: Record<number, { id: number, rate?: number }> = {}
    const sound: EventSound & { channels: ({ id: number } | null)[] } = {
      channels: [null, { id: 0x21 }],
      effect: (id: number, ch?: number): { id: number, rate?: number } => { log.push('effect ' + id + '/' + ch); return (handles[id] = { id }) },
      playTune: (n) => { log.push('tune ' + n) },
      stopTune: () => { log.push('stop tune') },
      silence: () => { log.push('silence') }
    }
    const events = new StationEvents({
      sound,
      text: { status: (id: number, param?: number) => 'status ' + id + (param === undefined ? '' : ' ' + param) },
      say: (t) => { log.push('say ' + t) },
      shake: (n) => { log.push('shake ' + n) },
      terminal: { open: (s) => { log.push('terminal ' + s) } },
      // (a stand-in state, logged as it is given)
      terminalState: () => 'state' as unknown as TerminalState,
      letter: { start: (o, r) => { log.push('letter ' + o + ' ' + r) } },
      factoryScreen: { open: (n) => { log.push('desk ' + n) } },
      onLeft: () => { log.push('left') },
      onLost: (kind, bulb) => { log.push('lost ' + kind + ' ' + bulb) }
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
    events.handle('left', { allDead: false })
    events.handle('lost', { text: 'bulb', bulb: 2 })
    // (a lost event without its bulb, as an older server sent it)
    events.handle(...(['lost', { text: 'destruct' }] as unknown as SentEventArgs))
    events.handle('hatch')
    // (a name the page is never sent does nothing)
    events.handle(...(['unknown'] as unknown as SentEventArgs))
    expect(log).toEqual(['say status 3 2', 'say PLAIN', 'shake 6', 'tune 2', 'stop tune', 'silence', 'terminal state',
      'letter 1 3', 'desk 1', 'left', 'lost bulb 2', 'lost destruct undefined', 'say HATCH'])
  })

  it('should play a sound by id alone or with its channel and rate, and the noise unless it was the last on channel 1', () => {
    const { events, log, sound, handles } = setUp()
    events.handle('sound', { id: 7 })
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
