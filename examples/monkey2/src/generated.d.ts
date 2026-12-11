// The module that tools/gen makes from one's own copy of the game: declared, so that a clone without it type checks
declare module '*/build/game/scripts.js' {
  const scripts: import('./types.ts').ScriptsModule
  export default scripts
}
