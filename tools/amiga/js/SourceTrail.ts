// SourceTrail: keeps a remake's links to the original's code once the code no longer names addresses. For each
// .js or .ts file of a source folder at a given git commit, every line that names a routine or an address is written
// to <notes folder>/<File>.md as a table (line, addresses, the line as written), so a rule can still be traced
// to the listing after AddressLint has cleaned the code. Run it on the last commit before the clean-up.
// From local/wreckers/tools/sources.mjs.
//
//   npx tsx js/SourceTrail.ts <commit> <source folder in the repository> <notes folder> [regex]
//   (run from the repository; default regex as AddressLint)
import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

/** A line of a source file that names addresses. */
export interface SourceTrailRow {
  line: number
  refs: string[]
  text: string
}

/** A source file's lines that name addresses. */
export interface SourceTrailFile {
  name: string
  file: string
  rows: SourceTrailRow[]
}

export class SourceTrail {
  static readonly PATTERN = /F_[0-9A-F]{4,5}|\$[0-9A-F]{3,5}\b|L_[0-9A-F]{4,5}/g

  declare commit: string
  declare folder: string
  declare notes: string
  declare pattern: RegExp

  /**
   * @param commit the git commit whose source still names addresses
   * @param folder the source folder, relative to the repository root
   * @param notes the folder to write the trail into
   * @param pattern a global regex for addresses
   */
  constructor (commit: string, folder: string, notes: string, pattern: RegExp = SourceTrail.PATTERN) {
    this.commit = commit
    this.folder = folder.replace(/\/?$/, '/')
    this.notes = notes
    this.pattern = pattern
  }

  git (...args: string[]): string {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 })
  }

  /** @returns per file, its name, path and the lines naming addresses */
  collect (): SourceTrailFile[] {
    const files = this.git('ls-tree', '--name-only', this.commit, this.folder).split('\n').filter((f) => /\.(m?js|ts)$/.test(f))
    const out: SourceTrailFile[] = []
    for (const file of files) {
      const rows: SourceTrailRow[] = []
      this.git('show', this.commit + ':' + file).split('\n').forEach((text, i) => {
        const found = text.match(this.pattern)
        if (found) rows.push({ line: i + 1, refs: [...new Set(found)], text: text.trim() })
      })
      if (rows.length) out.push({ name: path.basename(file).replace(/\.m?js$/, ''), file, rows })
    }
    return out
  }

  /** Write one Markdown file per source file; returns the number of lines recorded. */
  write (): number {
    fs.mkdirSync(this.notes, { recursive: true })
    let total = 0
    for (const { name, file, rows } of this.collect()) {
      total += rows.length
      const md = [`# Sources: ${name}`, '',
        `Where \`${file}\` came from in the original, as its comments said at commit ${this.commit} (line numbers are`,
        'that commit\'s).', '', '| Line | Addresses | As written |', '|---|---|---|',
        ...rows.map((r) => `| ${r.line} | ${r.refs.join(', ')} | ${r.text.replace(/\|/g, '\\|').replace(/`/g, "'")} |`), '']
      fs.writeFileSync(path.join(this.notes, name + '.md'), md.join('\n'))
    }
    return total
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [commit, folder, notes, regex] = process.argv.slice(2)
  if (!commit || !folder || !notes) {
    console.log('usage: npx tsx js/SourceTrail.ts <commit> <source folder> <notes folder> [regex]')
    process.exit(2)
  }
  const trail = new SourceTrail(commit, folder, notes, regex ? new RegExp(regex, 'g') : undefined)
  console.log(`${trail.write()} lines into ${notes}`)
}
