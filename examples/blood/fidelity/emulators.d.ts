// What the checks use of js-dos's emulators beyond the package's own types: the global its script sets, and the
// WebAssembly module inside its Node backend's transport, whose heap holds DOSBox's emulated RAM (fidelity/mem.ts).
import type { BackendOptions, CommandInterface, Emulators, InitFs } from 'emulators'

/** The Node backend's transport: its WebAssembly module and that module's heap */
export interface EmulatorTransport {
  module: { HEAPU8: Uint8Array }
}

/** A DOSBox run by the Node backend, its transport reachable */
export type NodeCommandInterface = CommandInterface & { transport: EmulatorTransport }

/** The emulators as the checks use them: DOSBox under Node, with its transport */
export interface NodeEmulators extends Omit<Emulators, 'dosboxNode'> {
  dosboxNode: (init: InitFs, options?: BackendOptions) => Promise<NodeCommandInterface>
}

declare global {
  /** Set by requiring the emulators package */
  var emulators: NodeEmulators
}
