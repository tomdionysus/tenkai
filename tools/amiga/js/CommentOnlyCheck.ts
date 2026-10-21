// CommentOnlyCheck: shows that edits to a folder of JavaScript changed comments and layout only. Each changed
// file, minified with esbuild (which drops comments and whitespace), must equal the same file at a commit,
// minified. Use it after a pass that rewrites comments (such as removing addresses with AddressLint), so the
// remake's checks against the original need not be run again. From local/wreckers/tools/samecode.mjs.
// Needs esbuild (resolved from the folder you run it in, or from the kit's folder and above).
//
//   npx tsx js/CommentOnlyCheck.ts <source folder in the repository> [commit, default HEAD]   (run from the repository)
import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'

/** Code in, the same code minified out. */
export type CodeTransform = (code: string) => string

/** A changed file and what changed in it. */
export interface CommentOnlyResult {
  file: string
  verdict: 'same' | 'code changed' | 'new file'
}

export class CommentOnlyCheck {
  declare folder: string
  declare commit: string
  declare transform: CodeTransform

  /**
   * @param folder the source folder, relative to the repository root
   * @param commit the commit to compare with
   * @param transform (code) => minified code; default esbuild's transformSync
   */
  constructor (folder: string, commit: string = 'HEAD', transform: CodeTransform | null = null) {
    this.folder = folder
    this.commit = commit
    this.transform = transform || CommentOnlyCheck.esbuild()
  }

  static esbuild (): CodeTransform {
    let esbuild: typeof import('esbuild') | null = null
    for (const from of [path.join(process.cwd(), 'noop.js'), fileURLToPath(import.meta.url)]) {
      try {
        esbuild = createRequire(from)('esbuild')
        break
      } catch (e) {}
    }
    if (!esbuild) throw new Error('esbuild not found (from the current folder or this script\'s)')
    const found = esbuild
    return (code) => found.transformSync(code, { minify: true, loader: 'ts', format: 'esm' }).code
  }

  git (...args: string[]): string {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 })
  }

  /** @returns each changed file with its verdict */
  results (): CommentOnlyResult[] {
    const changed = this.git('diff', '--name-only', this.commit, '--', this.folder).split('\n').filter((f) => /\.(m?js|ts)$/.test(f))
    const root = this.git('rev-parse', '--show-toplevel').trim()
    return changed.map((file): CommentOnlyResult => {
      let before
      try {
        before = this.git('show', this.commit + ':' + file)
      } catch (e) {
        return { file, verdict: 'new file' }
      }
      const after = fs.readFileSync(path.join(root, file), 'utf8')
      return { file, verdict: this.transform(before) === this.transform(after) ? 'same' : 'code changed' }
    })
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [folder, commit] = process.argv.slice(2)
  if (!folder) {
    console.log('usage: npx tsx js/CommentOnlyCheck.ts <source folder> [commit]')
    process.exit(2)
  }
  const results = new CommentOnlyCheck(folder, commit || 'HEAD').results()
  for (const r of results) if (r.verdict !== 'same') console.log(`${r.verdict}: ${r.file}`)
  const bad = results.filter((r) => r.verdict === 'code changed').length
  console.log(`${results.length} files changed, ${bad} with code changes`)
  process.exit(bad ? 1 : 0)
}
