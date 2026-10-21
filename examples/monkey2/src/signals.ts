/**
 * Signals thrown through generated scripts: STOP ends a script whose slot was killed while it ran other
 * scripts; SKIP is thrown into a cutscene that is skipped, to the try block its override set up.
 */
const STOP = { signal: 'stop' }
const SKIP = { signal: 'skip' }

export { STOP, SKIP }
