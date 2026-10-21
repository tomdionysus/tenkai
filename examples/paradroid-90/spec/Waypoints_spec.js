import { describe, it, expect } from 'vitest'
import { Waypoints } from '../common/Waypoints.js'
import { Memory } from '../tools/original/Memory.js'
import { WaypointsReader } from '../tools/original/WaypointsReader.js'

describe('Waypoints', () => {
  const at = 0x4000
  const memory = () => {
    const m = new Memory()
    const bytes = [
      2, 0x45, 2, 1, 2, 0, 0, 0,
      3, 0x06, 1, 0, 0, 0, 0, 0,
      4, 0x87, 0xff, 0xff, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0
    ]
    bytes.forEach((b, i) => m.setByte(at + i, b))
    return m
  }

  it('should count the waypoints up to a place of 0', () => {
    expect(WaypointsReader.read(memory(), at).count).toBe(3)
  })

  it('should keep the waypoints, the end and one more', () => {
    expect(WaypointsReader.read(memory(), at).waypoints.length).toBe(5)
  })

  it('should give eight bytes a waypoint', () => {
    expect(Waypoints.SIZE).toBe(8)
  })

  it('should give a waypoint\'s place word', () => {
    const w = WaypointsReader.read(memory(), at)
    expect(w.place(0)).toBe(0x0245)
    expect(w.place(8)).toBe(0x0306)
  })

  it('should give a waypoint\'s place in pixels, the column without its flags', () => {
    const w = WaypointsReader.read(memory(), at)
    expect(w.y(0)).toBe(16)
    expect(w.x(0)).toBe(40)
    expect(w.x(16)).toBe(56)
  })

  it('should give the column byte with its flags as the robots read it', () => {
    const w = WaypointsReader.read(memory(), at)
    expect(w.rawX(0)).toBe(0x45 << 3)
    expect(w.rawX(16)).toBe(0x87 << 3)
  })

  it('should give how many waypoints one links to, signed', () => {
    const w = WaypointsReader.read(memory(), at)
    expect(w.links(0)).toBe(2)
    expect(w.links(8)).toBe(1)
    expect(w.links(16)).toBe(-1)
  })

  it('should give a link as the offset of the waypoint it names', () => {
    const w = WaypointsReader.read(memory(), at)
    expect(w.link(0, 0)).toBe(8)
    expect(w.link(0, 1)).toBe(16)
    expect(w.link(8, 0)).toBe(0)
  })

  it('should give a negative link signed', () => {
    expect(WaypointsReader.read(memory(), at).link(16, 0)).toBe(-8)
  })

  it('should read a link past a waypoint\'s own on into the next', () => {
    const w = WaypointsReader.read(memory(), at)
    expect(w.link(0, 5)).toBe(3 << 3)
  })

  it('should read an empty list', () => {
    const w = WaypointsReader.read(new Memory(), at)
    expect(w.count).toBe(0)
    expect(w.waypoints.length).toBe(2)
  })
})
